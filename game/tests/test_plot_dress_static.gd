## The plot dressing's still part from the baked store (P2-518, game/world/plots/plot_dress_static.gd): the stored entry
## reads back equal to the build in script to the byte, the key follows the tile file, the parked vehicles stay
## records in file order, a tile prepares the same meshes with the store on and off, and the offline step takes
## `--only=plots/<tile>`.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Static := preload("res://world/plots/plot_dress_static.gd")
const PlotDress := preload("res://world/systems/plot_dress.gd")
const PlotKit := preload("res://world/plots/plot_kit.gd")
const Baked := preload("res://world/baked/baked_libs.gd")
const Tool := preload("res://world/baked/tools/bake_libs.gd")

var t
var tree: SceneTree

const REC := {
	"p": [["sedan", 10.0, 0.0, 20.0, 0.0, 0.3], ["scooter", 14.0, 0.0, 20.0, 1.5, 0.6], ["gate", 30.0, 0.0, 5.0, 0.0, 0.5],
		["barricade", 40.0, 0.0, 40.0, 0.0, 0.2], ["fuel_canopy", 60.0, 0.0, 60.0, 0.4, 0.1], ["auto", 70.0, 0.0, 20.0, 0.2, 0.9]],
	"w": [["compound", [0.0, 0.0, 5.0, 27.4, 0.0, 5.0]], ["railing", [0.0, 0.0, 9.0, 20.0, 0.0, 9.0]], ["hedge", [0.0, 0.0, 12.0, 8.0, 0.0, 12.0]],
		["strip_chowk", [100.0, 0.0, 0.0, 100.0, 0.0, 4.0, 120.0, 0.0, 0.0, 120.0, 0.0, 4.0]]],
	"l": [[8.75, 0.0, 17.6, 8.75, 0.0, 22.4, 0], [12.0, 0.0, 17.6, 12.0, 0.0, 22.4, 1]],
}


func _dir(rec: Dictionary) -> String:
	var dir := Check.tmp_dir("plot_static")
	DirAccess.make_dir_recursive_absolute(dir + "plots")
	var f := FileAccess.open(dir + "plots/0_0.json", FileAccess.WRITE)
	f.store_string(JSON.stringify(rec))
	f.close()
	return dir


func test_stored_entry_reads_back_equal_to_the_script_build() -> void:
	PlotKit.warm()
	Baked.set_enabled(1)
	var dir := _dir(REC)
	var lib := Static.store_of(dir)
	Baked.drop(lib, "0_0")
	Baked.reset_stats()
	var built := Static.of(dir, "0_0")
	var read := Static.of(dir, "0_0")
	var s: Dictionary = Baked.info().get(lib, {})
	t.ok(int(s.get("built", 0)) == 1 and int(s.get("wrote", 0)) == 1 and int(s.get("hit", 0)) == 1, "built and written once, then read from the store (%s)" % s)
	var script := Static.build_file(dir + "plots/0_0.json")
	t.ok(not script.is_empty() and var_to_bytes(read) == var_to_bytes(script) and var_to_bytes(built) == var_to_bytes(script), "the stored still part equals the build in script to the byte")
	t.ok((script.far as Array).size() > 0 and (script.near as Array).size() > 0 and not (script.paint as Array).is_empty(), "walls and big props, small props and paint each have surfaces")
	t.ok(int(script.walls) == 4 and (script.walk as Array).size() > 0, "four walls and the Chowk strip's walk solids (%d)" % (script.walk as Array).size())
	Baked.drop(lib, "0_0")
	Baked.set_enabled(-1)


func test_parked_vehicles_stay_records_in_file_order() -> void:
	PlotKit.warm()
	var got := Static.build(REC)
	var kinds := (got.vehicles as Array).map(func(p: Array) -> String: return str(p[0]))
	t.ok(kinds == ["sedan", "scooter", "auto"], "the parked records in file order, props left out (%s)" % [kinds])


func test_key_follows_the_tile_file() -> void:
	var dir := _dir(REC)
	var path := dir + "plots/0_0.json"
	var k1 := Static.key_of(path)
	t.ok(k1 == Static.key_of(path), "the same file gives the same key")
	var moved: Dictionary = REC.duplicate(true)
	moved.p[2][1] = 31.0
	_dir(moved)
	t.ok(Static.key_of(path) != k1, "a moved gate gives a new key")
	t.ok(Static.code() == Baked.code_key(["res://world/plots/plot_dress_static.gd"]), "the code key follows this builder's closure")


func test_prepare_makes_the_same_meshes_with_the_store_on_and_off() -> void:
	var dir := _dir(REC)
	var tile := {"key": Vector2i(0, 0), "origin": Vector3(0, 100, 0)}
	var parts := []
	for on in [0, 1, 1]:
		Baked.set_enabled(on)
		var sys = PlotDress.new(Node3D.new(), dir, {"tiles": {"0_0": 10}})
		sys.models_on = false
		var part: Dictionary = sys.prepare(tile)
		var sig := []
		for m: Dictionary in part.meshes:
			var mesh: ArrayMesh = m.mesh
			sig.append([m.level, mesh.get_surface_count(), mesh.get_aabb()])
		parts.append([sig, part.triangles, part.vehicles, part.walls, (part.walk as Array).size(), (part.solid as Array).size()])
		sys.root.free()
	Baked.set_enabled(-1)
	t.ok(parts[0] == parts[1] and parts[1] == parts[2], "built in script, built and written, and read: the same levels, surfaces, bounds and counts (%s)" % [parts[0]])
	Baked.drop(Static.store_of(dir), "0_0")


func test_offline_step_takes_one_plot_tile() -> void:
	var o := Tool.parse(PackedStringArray(["--only=plots/0_0"]))
	t.ok(o.only == [["plots", "0_0"]] and Tool.wanted(o.only, "plots", "0_0") and not Tool.wanted(o.only, "plots", "1_0"), "--only=plots/<tile> names that tile only")
