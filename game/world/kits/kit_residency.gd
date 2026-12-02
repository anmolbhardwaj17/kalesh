## The district residency set of the area kits' textures (P2-510): a kit's tiles, atlas and sign images are on the GPU
## only while a held tile uses the kit. Godot has no texture streaming, so with every kit loaded at boot video memory
## would grow with each new building set (the scaling review 2026-11-27, change 3b).
##
## How it works:
## - `scan(index, kit_of)` (once, at the city's setup) reads the header of every tile of the folder on a worker thread
##   and keeps the kits each tile's placements use: the district map of the kits.
## - `near(focus)` (main thread, buildings.gd tick) wants the kits of every tile whose square lies within AHEAD_M of the
##   focus: the margin ring, 250 m past the held ring and its hysteresis band, so a kit loads while its district is
##   still about 250 m away (8 s at 120 km/h).
## - `want(tile, kits)` (any thread, from buildings.gd prepare) records the kits a held tile uses (a tile read before
##   the scan is done, a teleport).
## - `tick()` (main thread, every frame) starts a threaded load (ResourceLoader.load_threaded_request) of every wanted
##   kit not yet loaded, binds a kit to its materials once its three files are in (module_library.gd bind_kit), and
##   frees a kit no held tile has wanted for GRACE_S seconds (unbind_kit drops the last reference; the engine frees it).
## - `ensure(kits)` (main thread, buildings.gd attach) binds any kit the tile needs that is still loading, at once: a tile
##   never draws without its textures. It is the rare case (a teleport, the boot); `info().syncLoads` counts it.
## - `release()` (main thread, the city leaves the scene) frees every kit but the common ones at once and forgets every
##   want and the margin ring: the library outlives the city (P2-687).
## - The common library stays: COMMON kits (the shells' layers) and the kit noise are never freed.
## `--style-off=residency` keeps every kit loaded from boot (the A/B and the fallback).
extends RefCounted

## seconds a kit no held tile wants stays loaded before it is freed (a U-turn at a district edge does not reload it)
const GRACE_S := 20.0
## seconds a want from a tile that never attached is kept (a read cancelled by a teleport never calls drop)
const STALE_S := 30.0
## metres from the focus to a tile's square within which its kits are wanted: the play ring (375 m), its hysteresis
## band (125 m) and the margin ring (250 m)
const AHEAD_M := 750.0
## module_library.gd TEX_DIR
const TEX_DIR := "res://world/kits/textures/"
const BootPreload := preload("res://core/boot_preload.gd")

## the grace in use (GRACE_S; tests set 0)
var grace_s := GRACE_S
## the module library whose materials take the textures (module_library.gd), weak: the library owns this set (a strong
## reference both ways is a cycle that never frees, and the kit textures leak at exit)
var _lib_ref: WeakRef
## kits never freed
var common: PackedStringArray
## kit -> "loading" | "in"
var state := {}
## (P2-698) False in a headless run (BootPreload.threads_make_resources): the loader's threads would make the kit's
## textures while the main thread makes its own, and the dummy renderer's texture RID owner is not thread safe. Then
## `tick` loads a wanted kit at once on the main thread.
var threaded: bool = BootPreload.threads_make_resources()
## kit -> the msec it was last wanted
var last_want := {}
## the counters of info()
var loads := 0
var frees := 0
var sync_loads := 0
var worst_bind_ms := 0.0
var worst_sync_ms := 0.0
## the longest bind made by tick (a kit loaded ahead: no frame should feel it) and the longest tick
var worst_tick_bind_ms := 0.0
var worst_tick_ms := 0.0
var _wants := {}
var _want_t := {}
var _attached := {}
var _mutex := Mutex.new()
## the district map of the scan: tile key (Vector2i) -> kits (Array of String); the tile side in metres
var _map := {}
var _cell := 250.0
var _scan_task := -1
var _scan_jobs: Array = []
var _kit_of: Dictionary = {}
var scan_ms := 0
var _scan_t0 := 0
## the kits of the margin ring at the last near()
var _near := {}


func _init(library: RefCounted, common_kits: PackedStringArray) -> void:
	_lib_ref = weakref(library)
	common = common_kits
	for kit: String in common:
		_bind_now(kit)


## Any thread: the kits a tile uses (replaces what it wanted before).
func want(tile_key: Variant, kits: Array) -> void:
	_mutex.lock()
	_wants[tile_key] = kits.duplicate()
	_want_t[tile_key] = Time.get_ticks_msec()
	_mutex.unlock()


## Main thread: the tile is attached (its wants hold until drop).
func attached(tile_key: Variant) -> void:
	_mutex.lock()
	_attached[tile_key] = true
	_mutex.unlock()


## Main thread: the tile left the ring.
func drop(tile_key: Variant) -> void:
	_mutex.lock()
	_wants.erase(tile_key)
	_want_t.erase(tile_key)
	_attached.erase(tile_key)
	_mutex.unlock()


## Starts the scan of every tile header of the index (tile_index.gd) on the worker pool: the district map of the kits.
## `kit_of` module id -> kit (module_library.gd, read only on the workers).
func scan(index: RefCounted, kit_of: Dictionary) -> void:
	if _scan_task >= 0 or not _map.is_empty() or index == null:
		return
	_cell = float(index.size)
	_kit_of = kit_of
	_scan_jobs = []
	for key: Vector2i in index.tiles:
		# (P2-468) the composite city's frame tiles hold no placements: their 1,611 headers stay unread
		if str(index.sets.get(key, "pilot")) in ["frame", "framerim"]:
			continue
		_scan_jobs.append([key, index.path(key)])
	_scan_t0 = Time.get_ticks_msec()
	_scan_task = WorkerThreadPool.add_group_task(_scan_one, _scan_jobs.size(), -1, false, "kit residency scan")


func _scan_one(i: int) -> void:
	var job: Array = _scan_jobs[i]
	var f := FileAccess.open(str(job[1]), FileAccess.READ)
	if f == null or f.get_length() < 12 or f.get_buffer(4).get_string_from_ascii() != "KTL1":
		return
	f.get_32()
	var n := f.get_32()
	var h: Variant = JSON.parse_string(f.get_buffer(n).get_string_from_utf8())
	if not (h is Dictionary):
		return
	var kits := {}
	for p: Variant in (h as Dictionary).get("placements", []):
		if p is Dictionary and _kit_of.has(str(p.module)):
			kits[_kit_of[str(p.module)]] = true
	_mutex.lock()
	_map[job[0]] = kits.keys()
	_mutex.unlock()


## Waits for the scan's workers (the city leaves the tree: a group task left uncollected at exit is an engine error).
func finish() -> void:
	if _scan_task >= 0:
		WorkerThreadPool.wait_for_group_task_completion(_scan_task)
		_scan_task = -1
		_scan_jobs = []


## Main thread: the city leaves the scene (its tree_exiting, buildings.gd; its core disposed its tiles before). Every kit but the
## common ones is freed now, not GRACE_S later: the library is static and outlives the city, so without this the last
## district's textures (three a kit) stayed bound until a next city ticked, and a want of a tile read but never attached
## (a cancelled read, a bad tile) and the margin ring went over to the next city (P2-687: test_streaming's object count
## after dispose was 15 textures over, and a stale want's threaded load made it vary from run to run).
func release() -> void:
	_mutex.lock()
	_wants.clear()
	_want_t.clear()
	_attached.clear()
	_mutex.unlock()
	_near = {}
	var lib: RefCounted = _lib_ref.get_ref()
	for kit: String in state.keys():
		if common.has(kit):
			continue
		if state[kit] == "loading":
			# collect the threaded loads, or the loader keeps them (and their textures) for a get that never comes
			for p: String in paths(kit):
				if ResourceLoader.load_threaded_get_status(p) != ResourceLoader.THREAD_LOAD_INVALID_RESOURCE:
					ResourceLoader.load_threaded_get(p)
		elif lib != null:
			lib.unbind_kit(kit)
		state.erase(kit)
		frees += 1


## True once the district map is read.
func scanned() -> bool:
	if _scan_task >= 0 and WorkerThreadPool.is_group_task_completed(_scan_task):
		WorkerThreadPool.wait_for_group_task_completion(_scan_task)
		_scan_task = -1
		_scan_jobs = []
		scan_ms = Time.get_ticks_msec() - _scan_t0
	return _scan_task < 0 and not _map.is_empty()


## Main thread: the margin ring round the focus (world metres) from the district map.
func near(focus: Vector3) -> void:
	if not scanned():
		return
	var out := {}
	var r := AHEAD_M
	var k0 := Vector2i(floori((focus.x - r) / _cell), floori((focus.z - r) / _cell))
	var k1 := Vector2i(floori((focus.x + r) / _cell), floori((focus.z + r) / _cell))
	for kx in range(k0.x, k1.x + 1):
		for kz in range(k0.y, k1.y + 1):
			var key := Vector2i(kx, kz)
			if not _map.has(key):
				continue
			var dx := maxf(0.0, maxf(kx * _cell - focus.x, focus.x - (kx + 1) * _cell))
			var dz := maxf(0.0, maxf(kz * _cell - focus.z, focus.z - (kz + 1) * _cell))
			if dx * dx + dz * dz > r * r:
				continue
			for kit: String in _map[key]:
				out[kit] = true
	_near = out


## The kits wanted now by the held tiles, the margin ring and the common library.
func wanted() -> Dictionary:
	var now := Time.get_ticks_msec()
	var out := _near.duplicate()
	for kit: String in common:
		out[kit] = true
	_mutex.lock()
	for key: Variant in _wants.keys():
		if not _attached.has(key) and now - int(_want_t[key]) > int(STALE_S * 1000.0):
			_wants.erase(key)
			_want_t.erase(key)
			continue
		for kit: String in _wants[key]:
			out[kit] = true
	_mutex.unlock()
	return out


## Main thread, every frame: start the loads of wanted kits, bind the loaded ones, free the ones long unwanted.
func tick() -> void:
	var t0 := Time.get_ticks_usec()
	_tick()
	worst_tick_ms = maxf(worst_tick_ms, (Time.get_ticks_usec() - t0) / 1000.0)


func _tick() -> void:
	var now := Time.get_ticks_msec()
	var w := wanted()
	for kit: String in w:
		last_want[kit] = now
		if not state.has(kit):
			loads += 1
			if not threaded:
				_bind_now(kit)  # (P2-698) headless: loaded here, on the main thread
				continue
			for p: String in paths(kit):
				ResourceLoader.load_threaded_request(p, "", false, ResourceLoader.CACHE_MODE_REUSE)
			state[kit] = "loading"
	for kit: String in state.keys():
		if state[kit] == "loading":
			var done := true
			for p: String in paths(kit):
				if ResourceLoader.load_threaded_get_status(p) == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
					done = false
			if done:
				var tb := Time.get_ticks_usec()
				_bind_now(kit)
				worst_tick_bind_ms = maxf(worst_tick_bind_ms, (Time.get_ticks_usec() - tb) / 1000.0)
		elif not w.has(kit) and not common.has(kit) and now - int(last_want.get(kit, now)) >= int(grace_s * 1000.0):
			var lib: RefCounted = _lib_ref.get_ref()
			if lib != null:
				lib.unbind_kit(kit)
			state.erase(kit)
			frees += 1


## Main thread: the given kits are bound now (loads at once what is still loading or not asked for yet).
func ensure(kits: Array) -> void:
	for kit: String in kits:
		if state.get(kit, "") == "in":
			continue
		var t0 := Time.get_ticks_usec()
		if not state.has(kit):
			loads += 1
		_bind_now(kit)
		sync_loads += 1
		worst_sync_ms = maxf(worst_sync_ms, (Time.get_ticks_usec() - t0) / 1000.0)


func _bind_now(kit: String) -> void:
	var t0 := Time.get_ticks_usec()
	var tex := {}
	for p: String in paths(kit):
		var status := ResourceLoader.load_threaded_get_status(p)
		var r: Resource = null
		if status == ResourceLoader.THREAD_LOAD_LOADED or status == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			r = ResourceLoader.load_threaded_get(p)
		if r == null:
			r = load(p)
		tex[p.get_file().get_basename().trim_prefix(kit + "_")] = r
	var lib: RefCounted = _lib_ref.get_ref()
	if lib != null:
		lib.bind_kit(kit, tex)
	state[kit] = "in"
	last_want[kit] = Time.get_ticks_msec()
	worst_bind_ms = maxf(worst_bind_ms, (Time.get_ticks_usec() - t0) / 1000.0)


## The kit's image files: tiles (a texture array), atlas, signs, and (P2-756) the signs of its place copy
## (module_library.gd sign_places: <kit>_signs_<suffix>.png, bound as "signs_<suffix>").
func paths(kit: String) -> PackedStringArray:
	var d := TEX_DIR
	var out := PackedStringArray([d + kit + "_tiles.png", d + kit + "_atlas.png", d + kit + "_signs.png"])
	var lib: RefCounted = _lib_ref.get_ref() if _lib_ref != null else null
	var sp: Variant = lib.get("sign_places") if lib != null else null
	if sp is Dictionary and (sp as Dictionary).has(kit):
		var p := d + kit + "_signs_" + str(sp[kit]) + ".png"
		if ResourceLoader.exists(p):
			out.append(p)
	return out


## Clears the worst times (a measured window starts: city('vram', {reset: true})).
func reset_worst() -> void:
	worst_bind_ms = 0.0
	worst_sync_ms = 0.0
	worst_tick_bind_ms = 0.0
	worst_tick_ms = 0.0


func resident() -> PackedStringArray:
	var out := PackedStringArray()
	for kit: String in state:
		if state[kit] == "in":
			out.append(kit)
	out.sort()
	return out


func info() -> Dictionary:
	var loading := PackedStringArray()
	for kit: String in state:
		if state[kit] == "loading":
			loading.append(kit)
	_mutex.lock()
	var tiles := _wants.size()
	_mutex.unlock()
	return {"on": true, "resident": resident(), "loading": loading, "common": common, "tiles": tiles, "near": _near.keys(),
		"mapTiles": _map.size(), "scanMs": scan_ms, "aheadM": AHEAD_M, "loads": loads,
		"frees": frees, "syncLoads": sync_loads, "worstBindMs": snappedf(worst_bind_ms, 0.01),
		"worstSyncMs": snappedf(worst_sync_ms, 0.01),
		"worstTickBindMs": snappedf(worst_tick_bind_ms, 0.01), "worstTickMs": snappedf(worst_tick_ms, 0.01), "graceS": grace_s}
