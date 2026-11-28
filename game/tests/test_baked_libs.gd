## The baked libraries (P2-509, game/world/baked/baked_libs.gd): the source references a key follows, the closure over
## files, keys that follow their inputs and ignore dictionary order, the store's write, read, stale and drop, a change
## to one landmark recipe or one kit row moving only that entry's key, the module and infra surfaces read back equal to
## the ones built in script, and the offline step's arguments.
extends RefCounted

const Baked := preload("res://world/baked/baked_libs.gd")
const Library := preload("res://world/kits/module_library.gd")
const Modules := preload("res://world/kits/kit_modules.gd")
const KitBuild := preload("res://world/landmarks/kit_build.gd")
const Tool := preload("res://world/baked/tools/bake_libs.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const Infra := preload("res://world/systems/infra.gd")
const LIB := "test_tmp"

var t
var tree: SceneTree


func test_refs_are_gd_and_json_string_literals_once_each() -> void:
	var text := 'const A := preload("res://a/b.gd")\nconst P := "res://c/d.json"\nvar x = load("res://a/b.gd")\nconst T := preload("res://t.png")\n# "res://e.gd" too'
	var got := Baked.refs_of(text)
	t.ok(got == PackedStringArray(["res://a/b.gd", "res://c/d.json", "res://e.gd"]), "refs: gd and json literals in order, no repeats, no png (%s)" % got)


func test_closure_follows_scripts_and_stops_at_data() -> void:
	var files := {
		"res://root.gd": 'preload("res://a.gd")\npreload("res://data.json")',
		"res://a.gd": 'preload("res://b.gd")\npreload("res://root.gd")',
		"res://b.gd": "no refs",
		"res://data.json": '{"x": "res://never.gd"}',
		"res://other.gd": "",
	}
	var got := Baked.closure(["res://root.gd"], func(p: String) -> String: return str(files.get(p, "")))
	t.ok(got == PackedStringArray(["res://a.gd", "res://b.gd", "res://data.json", "res://root.gd"]), "closure: scripts followed, a cycle once, json a leaf (%s)" % got)


func test_keys_follow_inputs_not_dictionary_order() -> void:
	var a := Baked.key_of("code", {"x": 1.5, "y": [1, 2]})
	t.ok(a == Baked.key_of("code", {"y": [1, 2], "x": 1.5}), "the same record in another key order gives the same key")
	t.ok(a != Baked.key_of("code", {"x": 1.5000001, "y": [1, 2]}), "a changed number gives a new key")
	t.ok(a != Baked.key_of("code2", {"x": 1.5, "y": [1, 2]}), "changed code gives a new key")
	t.ok(a.length() == 32 and a.is_valid_hex_number(), "a key is an md5 (%s)" % a)


func test_store_writes_reads_replaces_and_drops() -> void:
	Baked.set_enabled(1)
	Baked.drop(LIB, "one")
	var data := {"v": PackedVector3Array([Vector3(1, 2, 3), Vector3(-0.1, 0.2, 7.25)]), "i": PackedInt32Array([0, 1, 2]), "xf": Transform3D(Basis.IDENTITY, Vector3(4, 5, 6)), "lods": {0.25: PackedInt32Array([0, 0, 0])}}
	var k1 := Baked.key_of("c", 1)
	var k2 := Baked.key_of("c", 2)
	t.ok(Baked.read(LIB, "one", k1) == null, "nothing stored: a miss")
	t.ok(Baked.write(LIB, "one", k1, data), "written")
	t.ok(Baked.has(LIB, "one", k1) and not Baked.has(LIB, "one", k2), "stored under its key only")
	var got: Variant = Baked.read(LIB, "one", k1)
	t.ok(got is Dictionary and var_to_bytes(got) == var_to_bytes(data), "read back to the byte")
	t.ok(Baked.read(LIB, "one", k2) == null, "another key: stale, a miss")
	t.ok(Baked.write(LIB, "one", k2, {"n": 2}), "written under the new key")
	t.ok(Baked.files_of(LIB, "one").size() == 1 and Baked.has(LIB, "one", k2), "the old key's file is gone (%s)" % Baked.files_of(LIB, "one"))
	var built := [0]
	var v: Variant = Baked.cached(LIB, "one", k2, func() -> Dictionary: built[0] += 1; return {})
	t.ok(built[0] == 0 and (v as Dictionary).get("n") == 2, "cached reads a stored entry without building")
	v = Baked.cached(LIB, "two", k1, func() -> Dictionary: built[0] += 1; return {"m": 3})
	t.ok(built[0] == 1 and Baked.has(LIB, "two", k1), "cached builds a missing entry once and writes it back")
	Baked.set_enabled(0)
	t.ok(Baked.read(LIB, "one", k2) == null and not Baked.write(LIB, "three", k1, {}), "off: no reads, no writes")
	Baked.set_enabled(-1)
	t.ok(Baked.drop(LIB, "one") == 1 and Baked.drop(LIB, "two") == 1 and Baked.files_of(LIB, "one").is_empty(), "dropped")


## A landmark's key follows its own recipe's files: the India Gate's closure does not hold the Red Fort's recipe, so a
## change there leaves the India Gate entry as it is (criterion 4: a source change rebuilds only that entry).
func test_one_recipe_change_moves_only_its_landmark() -> void:
	var gate := Baked.closure([(KitBuild.RECIPES["india_gate"] as Script).resource_path], func(p: String) -> String: return FileAccess.get_file_as_string(p))
	var fort := Baked.closure([(KitBuild.RECIPES["red_fort"] as Script).resource_path], func(p: String) -> String: return FileAccess.get_file_as_string(p))
	t.ok("res://world/landmarks/recipes/india_gate.gd" in gate and not "res://world/landmarks/recipes/red_fort.gd" in gate, "India Gate's sources hold its recipe, not the Red Fort's")
	t.ok("res://world/landmarks/recipes/red_fort.gd" in fort and "res://world/landmarks/kit_mesh.gd" in fort, "the Red Fort's sources hold its recipe and the shared kit")
	print("    india_gate: %d source files, red_fort: %d" % [gate.size(), fort.size()])


## A kit's key is the kit code and the kit's own row and modules: a change to one kit's row in kits.json moves that
## kit's key only.
func test_one_kit_row_change_moves_only_its_kit() -> void:
	var data := Library.load_data()
	var code := Baked.code_key(Library.KIT_CODE, ["res://world/kits/module_library.gd"])
	var before := {}
	for kit: String in data.kits:
		before[kit] = Baked.key_of(code, [kit, data.kits[kit], []])
	var edited: Dictionary = data.duplicate(true)
	edited.kits["bazaar"]["accent"] = ["#123456"]
	var moved := []
	for kit: String in edited.kits:
		if Baked.key_of(code, [kit, edited.kits[kit], []]) != before[kit]:
			moved.append(kit)
	t.ok(moved == ["bazaar"], "only the edited kit's key moved (%s)" % [moved])


## What the store hands back is what the script builds: a kit's stored surfaces equal the ones drawn now, byte for byte.
func test_stored_kit_surfaces_equal_the_built_ones() -> void:
	Baked.set_enabled(1)
	Library.new(false)
	var dir := Baked.DIR + "kits/"
	var files := DirAccess.get_files_at(dir)
	t.ok(files.size() >= 8, "a file per kit (%d)" % files.size())
	var f := ""
	for name: String in files:
		if name.begins_with("bazaar."):
			f = name
	var stored: Dictionary = (ResourceLoader.load(dir + f, "", ResourceLoader.CACHE_MODE_IGNORE) as Resource).get_meta("data")
	var specs: Dictionary = Library.new(false).specs()["bazaar"]
	t.ok(stored.size() == specs.size(), "the bazaar file holds every bazaar module (%d of %d)" % [stored.size(), specs.size()])
	var n := 0
	for key: String in specs:
		var spec: Array = specs[key]
		var fresh := Library._surfaces(Modules.sink(spec[0], spec[1], "bazaar"), spec[0], spec[1])
		t.ok(var_to_bytes(fresh) == var_to_bytes(stored.get(key)), "bazaar %s: stored surfaces equal the built ones" % key.left(60))
		n += 1
		if n >= 8:
			break
	t.ok(n > 0, "compared %d bazaar modules" % n)
	Baked.set_enabled(-1)


## The infra kits of a tile: the stored surfaces equal the ones built in script (the pilot tiles; skipped without them).
func test_stored_infra_surfaces_equal_the_built_ones() -> void:
	var index: TileIndex = TileIndex.open("res://world/tiles/")
	if index.error != "" or index.infra.is_empty():
		print("    no pilot tiles with infra: skipped")
		return
	Baked.set_enabled(1)
	var host := Node3D.new()
	var infra: Infra = Infra.new(host, index.infra, "res://world/tiles/")
	var tid := "-1_-11"
	if not index.infra.has(tid):
		tid = str(index.infra.keys()[0])
	var key := Vector2i(int(tid.get_slice("_", 0)), int(tid.get_slice("_", 1)))
	var origin: Vector3 = index.tiles[key].origin
	var stored := infra.baked(tid, index.infra[tid], origin)
	var fresh := infra.surfaces(infra.with_near(tid, index.infra[tid]), origin)
	t.ok(var_to_bytes(stored) == var_to_bytes(fresh), "tile %s: stored infra surfaces equal the built ones (%d rows)" % [tid, (fresh.rows as Array).size()])
	t.ok(infra.store == "infra_tiles" and Baked.has(infra.store, tid, infra.cache_key(infra.with_near(tid, index.infra[tid]), origin)), "and stored under the tile's key in the pilot's library (%s)" % infra.store)
	infra = null
	host.free()
	Baked.set_enabled(-1)


func test_offline_step_arguments() -> void:
	var o := Tool.parse(PackedStringArray(["--only=kits/bazaar,landmarks", "--check", "--tiles=res://x/"]))
	t.ok(o.only == [["kits", "bazaar"], ["landmarks", ""]] and o.check and o.tiles == "res://x/", "parsed (%s)" % o)
	t.ok(Tool.wanted([], "infra", "1_2"), "no --only: everything")
	var c := Tool.parse(PackedStringArray(["--city=res://world/tiles_city/"]))
	t.ok(c.city == "res://world/tiles_city/" and c.tiles == "res://world/tiles/", "(P2-553) --city names the composite, the pilot folder stays (%s)" % c)
	t.ok(Tool.parse(PackedStringArray([])).city == "", "no --city: the composite is left alone")
	t.ok(Tool.wanted(o.only, "kits", "bazaar") and not Tool.wanted(o.only, "kits", "gali") and Tool.wanted(o.only, "kits"), "a named kit only")
	t.ok(Tool.wanted(o.only, "landmarks", "red_fort") and not Tool.wanted(o.only, "infra"), "a whole library")
