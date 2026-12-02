## Offline step of the baked libraries (P2-509), run by tools/libs/bake.mjs (and so by `npm run build`), never by the game:
##   godot --headless --path game -s res://world/baked/tools/bake_libs.gd [-- --tiles=res://world/tiles/ --city=res://world/tiles_city/ --only=<lib>[/<id>] --check]
## Brings every entry of the store (baked_libs.gd) up to date for the tile folder: the area kits' module surfaces, the
## landmark recipes of the folder's landmarks, the infrastructure kits of its tiles and their plot dressing (P2-518). An entry whose key matches is
## left alone, so after a source change only what that source builds is made again. `--only=kits/bazaar` (or
## `landmarks/red_fort`, `infra/-2_-14`, or a whole library) drops those entries first and builds them again: the dev
## path for one kit. `--check` builds nothing and lists the stale entries. Prints one `bake_libs:` line per library and
## exits 1 on an error. `--city=<composite folder>` (P2-553, tools/libs/bake.mjs passes it when the composite is there)
## also brings the composite city's own infra entries up to date: its rim and framerim tiles (store infra_tiles_city) and
## the frame tiles (infra_tiles_frame), keyed as the game keys them (world_stream.gd), so the frame streams with 0 builds.
extends SceneTree

const Baked := preload("res://world/baked/baked_libs.gd")
const Library := preload("res://world/kits/module_library.gd")
const KitBuild := preload("res://world/landmarks/kit_build.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const Infra := preload("res://world/systems/infra.gd")
const PlotStatic := preload("res://world/plots/plot_dress_static.gd")
const PlotKit := preload("res://world/plots/plot_kit.gd")
const CityIndex := preload("res://world/streaming/city_index.gd")

var _ran := false


func _process(_d: float) -> bool:
	if _ran:
		return false
	_ran = true
	var opts := parse(OS.get_cmdline_user_args())
	var err := run(opts)
	if err != "":
		printerr("bake_libs: ", err)
		quit(1)
	else:
		quit(0)
	return false


## {tiles, only: [[lib, id]], check} from the user args. Pure.
static func parse(args: PackedStringArray) -> Dictionary:
	var out := {"tiles": "res://world/tiles/", "city": "", "only": [], "check": false}
	for a: String in args:
		if a.begins_with("--tiles="):
			out.tiles = a.get_slice("=", 1)
		elif a.begins_with("--city="):
			out.city = a.get_slice("=", 1)
		elif a.begins_with("--only="):
			for one: String in a.get_slice("=", 1).split(",", false):
				var lib := one.get_slice("/", 0)
				out.only.append([lib, one.substr(lib.length() + 1) if "/" in one else ""])
		elif a == "--check":
			out.check = true
	return out


## True when `lib` (and `id`, "" for any) is named by `only`, or `only` is empty.
static func wanted(only: Array, lib: String, id := "") -> bool:
	if only.is_empty():
		return true
	for o: Array in only:
		if o[0] == lib and (o[1] == "" or id == "" or o[1] == id):
			return true
	return false


func run(o: Dictionary) -> String:
	var t0 := Time.get_ticks_msec()
	if not Baked.enabled():
		return "the store is off (--style-off=baked)"
	# the dev path: the named entries go first, so the passes below build them again
	if not o.check:
		for one: Array in o.only:
			# ("infra" is the tile folder's own library, Infra.store_of)
			var lib: String = Baked.lib_for(one[0], o.tiles) if one[0] in ["infra", "landmarks", "plots"] else one[0]
			if one[1] != "":
				print("bake_libs: dropped %d file(s) of %s/%s" % [Baked.drop(lib, one[1]), lib, one[1]])
			elif DirAccess.dir_exists_absolute(Baked.DIR + lib):
				for f: String in DirAccess.get_files_at(Baked.DIR + lib):
					DirAccess.remove_absolute(ProjectSettings.globalize_path(Baked.DIR + lib + "/" + f))
	if wanted(o.only, "kits") and not o.check:
		Library.new(false)
		_line("kits", t0)
	# (P2-345) the platform cars of the vehicle set: their staged arrays (pack_models.gd), so the boot's parked warm
	# never reads an imported pack
	if wanted(o.only, "platform_cars") and not o.check:
		var tp := Time.get_ticks_msec()
		var VM: GDScript = load("res://vehicles/vehicle_models.gd")
		var VS: GDScript = load("res://vehicles/vehicle_set.gd")
		for id: String in (VS.call("data").get("models", {}) as Dictionary):
			if bool(VM.call("is_platform", id)) and wanted(o.only, "platform_cars", id):
				load("res://vehicles/platform/pack_models.gd").call("model", id)
		_line("platform_cars", tp)
	var index: TileIndex = TileIndex.open(o.tiles)
	if index.error != "":
		print("bake_libs: no tile folder at %s (%s): landmarks and infra left as they are" % [o.tiles, index.error])
		return ""
	var stale := []
	if wanted(o.only, "landmarks"):
		var t1 := Time.get_ticks_msec()
		var todo := []
		var lms := Baked.lib_for("landmarks", o.tiles)
		for lm: Dictionary in KitBuild.with_interiors(index.landmarks):
			if KitBuild.has_recipe(lm) and wanted(o.only, "landmarks", str(lm.id)) and not Baked.has(lms, str(lm.id), KitBuild.cache_key(lm)):
				todo.append(lm.duplicate(true))
		stale.append_array(todo.map(func(lm: Dictionary) -> String: return lms + "/" + str(lm.id)))
		if not o.check:
			_pool(todo.size(), func(i: int) -> void: KitBuild.cached(todo[i], o.tiles))
		_line(lms, t1, todo.size())
	if (wanted(o.only, "infra") or wanted(o.only, Infra.store_of(o.tiles))) and not index.infra.is_empty():
		var t2 := Time.get_ticks_msec()
		var host := Node3D.new()
		var infra: Infra = Infra.new(host, index.infra, o.tiles)
		var todo := []
		for tid: String in index.infra:
			var key := Vector2i(int(tid.get_slice("_", 0)), int(tid.get_slice("_", 1)))
			var recs: Dictionary = index.infra[tid]
			if recs.is_empty() or not index.tiles.has(key) or not (wanted(o.only, "infra", tid) or wanted(o.only, infra.store, tid)):
				continue
			var origin: Vector3 = index.tiles[key].origin
			if not Baked.has(infra.store, tid, infra.cache_key(infra.with_near(tid, recs), origin)):
				todo.append([tid, recs, origin])
		stale.append_array(todo.map(func(t: Array) -> String: return infra.store + "/" + str(t[0])))
		if not o.check:
			_pool(todo.size(), func(i: int) -> void: infra.baked(todo[i][0], todo[i][1], todo[i][2]))
		_line(infra.store, t2, todo.size())
		infra = null
		host.free()
	if wanted(o.only, "plots") and not (index.plots.get("tiles", {}) as Dictionary).is_empty():
		var t3 := Time.get_ticks_msec()
		var lib := PlotStatic.store_of(o.tiles)
		var todo := []
		for tid: String in index.plots.tiles:
			var path: String = o.tiles + "plots/%s.json" % tid
			if wanted(o.only, "plots", tid) and FileAccess.file_exists(path) and not Baked.has(lib, tid, PlotStatic.key_of(path)):
				todo.append(tid)
		stale.append_array(todo.map(func(t: String) -> String: return lib + "/" + t))
		if not o.check:
			PlotKit.warm()
			_pool(todo.size(), func(i: int) -> void: PlotStatic.of(o.tiles, todo[i]))
		_line(lib, t3, todo.size())
	if o.city != "" and (wanted(o.only, "infra") or wanted(o.only, Infra.store_of(CityIndex.CITY_DIR)) or wanted(o.only, Infra.store_of(CityIndex.FRAME_DIR))):
		_composite(o, stale)
	if o.check:
		print("bake_libs: %d stale%s" % [stale.size(), (": " + ", ".join(PackedStringArray(stale))) if not stale.is_empty() else ""])
	print("bake_libs: done in %d ms" % (Time.get_ticks_msec() - t0))
	return ""


## (P2-553) The composite city's infra entries that are not the pilot's: every rim, framerim and frame tile with records,
## through an Infra made as world_stream.gd makes it for the city (the pilot's records give the tunnel mouths, the frame's
## records read lazily), so each key is the one the game asks for. Pilot tiles share the pilot folder's entries (above).
func _composite(o: Dictionary, stale: Array) -> void:
	var index: RefCounted = TileIndex.open(o.city)
	if index.error != "" or index.sets.is_empty():
		print("bake_libs: no composite city at %s (%s): its infra left as it is" % [o.city, index.error if index.error != "" else index.fallback])
		return
	var t0 := Time.get_ticks_msec()
	var host := Node3D.new()
	var infra: Infra = Infra.new(host, index.infra, index.layers, index.infra_store, index.infra_pilot, index.infra_lazy)
	var todo := []
	var per := {}
	for key: Vector2i in index.sets:
		if str(index.sets[key]) == "pilot" or not index.tiles.has(key):
			continue
		var tid := "%d_%d" % [key.x, key.y]
		if not infra.stores.has(tid):
			continue
		var lib: String = Infra.store_of(infra.stores[tid])
		if not (wanted(o.only, "infra", tid) or wanted(o.only, lib, tid)):
			continue
		var recs: Dictionary = index.infra.get(tid, {})
		if recs.is_empty() and str(infra.stores[tid]) == str(infra.lazy.get("folder", "")):
			recs = infra.lazy_records().get(tid, {})
		if recs.is_empty():
			continue
		var origin: Vector3 = index.tiles[key].origin
		per[lib] = int(per.get(lib, 0))
		if not Baked.has(lib, tid, infra.cache_key(infra.with_near(tid, recs), origin)):
			todo.append([tid, recs, origin])
			per[lib] = int(per[lib]) + 1
			stale.append(lib + "/" + tid)
	if not o.check:
		_pool(todo.size(), func(i: int) -> void: infra.baked(todo[i][0], todo[i][1], todo[i][2]))
	var libs := per.keys()
	libs.sort()
	for lib: String in libs:
		_line(lib, t0, int(per[lib]))
	infra = null
	host.free()


## Runs `n` builds on the worker pool (they make arrays only, no meshes: safe headless) and waits for them.
func _pool(n: int, job: Callable) -> void:
	if n == 0:
		return
	if n == 1:
		job.call(0)
		return
	var task := WorkerThreadPool.add_group_task(job, n, -1, true, "bake libs")
	WorkerThreadPool.wait_for_group_task_completion(task)


## One line per library: entries built and written (a kit that was up to date is read, `kept`); `stale` the entries
## found out of date before the pass (-1: the library checks its own, as the kits do).
func _line(lib: String, t0: int, stale := -1) -> void:
	var s: Dictionary = Baked.info().get(lib, {})
	print("bake_libs: %s %sbuilt %d, wrote %d, kept %d (%d ms)" % [lib, ("stale %d, " % stale) if stale >= 0 else "", int(s.get("built", 0)),
		int(s.get("wrote", 0)), int(s.get("hit", 0)), Time.get_ticks_msec() - t0])
