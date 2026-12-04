## The piece kits of kits.json `pieces` (P2-836, the CP trial): every piece names an asset library kind with a kind
## script and its Blender-made model from the intake, and the pieces of one interval fit each other as the kit sheet
## (harness/design/areas/cp_kit_sheet.md) measures them: the column stands on the walk and its abacus carries the
## bay's beam (no gap, no overlap over 1 cm), the beam is centred on the column axis, the walk strip runs from the shop
## face to past the column axis with the plinth wholly on it, and the interval is 2.3 m.
extends RefCounted

const Kinds := preload("res://world/props/prop_kinds.gd")
const KITS := "res://world/kits/kits.json"

var t
var tree: SceneTree


static func _data() -> Dictionary:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(KITS))
	return d as Dictionary if d is Dictionary else {}


## The lowest point of a kind's LOD0 out past `z_max` (the interval frame's z, `at` added): the beam's soffit.
static func _low_y(kind: String, at: Array, z_max: float) -> float:
	var path := Kinds.baked_path(kind)
	if not ResourceLoader.exists(path):
		return INF
	var root := (load(path) as PackedScene).instantiate()
	var mi := root.find_child("%s_LOD0" % kind, true, false) as MeshInstance3D
	var low := INF
	if mi != null:
		var off := Vector3(float(at[0]), float(at[1]), float(at[2]))
		for sf in mi.mesh.get_surface_count():
			for v: Vector3 in (mi.mesh.surface_get_arrays(sf)[Mesh.ARRAY_VERTEX] as PackedVector3Array):
				var w := v + off
				if w.z < z_max:
					low = minf(low, w.y)
	root.free()
	return low


## LOD0's box of a kind's baked model in the interval frame (the piece's `at` added), or an empty AABB.
static func _box(kind: String, at: Array) -> AABB:
	var path := Kinds.baked_path(kind)
	if not ResourceLoader.exists(path):
		return AABB()
	var root := (load(path) as PackedScene).instantiate()
	var mi := root.find_child("%s_LOD0" % kind, true, false) as MeshInstance3D
	var box := AABB()
	if mi != null:
		box = mi.mesh.get_aabb()
		box.position += Vector3(float(at[0]), float(at[1]), float(at[2]))
	root.free()
	return box


func test_cp_pieces_have_kinds_and_models() -> void:
	var pieces: Dictionary = (_data().get("pieces", {}) as Dictionary)
	t.ok(pieces.has("cp"), "kits.json pieces has the CP kit")
	var cp: Dictionary = pieces.get("cp", {})
	t.ok(absf(float(cp.get("interval_m", 0)) - 2.3) < 1e-6 and absf(float(cp.get("walk_m", 0)) - 3.5) < 1e-6, "a 2.3 m interval and a 3.5 m walk (the kit sheet)")
	var sheet := ProjectSettings.globalize_path("res://").path_join("..").path_join(str(cp.get("sheet", ""))).simplify_path()
	t.ok(FileAccess.file_exists(sheet), "the kit sheet is there (%s)" % cp.get("sheet", ""))
	for name: String in (cp.get("pieces", {}) as Dictionary):
		var p: Dictionary = cp.pieces[name]
		var kind := str(p.get("kind", ""))
		var info := Kinds.info(kind)
		t.ok(not info.is_empty(), "%s: %s has a kind script" % [name, kind])
		t.ok(str(info.get("source", "")) == "blender_model" and not bool(info.get("code", true)), "%s: %s is made in Blender, no code build" % [name, kind])
		t.ok(ResourceLoader.exists(Kinds.baked_path(kind)), "%s: the intake's baked model of %s is in the library" % [name, kind])
		t.ok(str(p.get("each", "")) in ["interval", "end"] and (p.get("at", []) as Array).size() == 3, "%s: placed by each interval or end, at an x, y, z" % name)


func test_cp_interval_pieces_fit_each_other() -> void:
	var cp: Dictionary = (_data().get("pieces", {}) as Dictionary).get("cp", {})
	var ps: Dictionary = cp.get("pieces", {})
	if not (ps.has("column") and ps.has("bay") and ps.has("walk")):
		t.ok(false, "the CP kit has a column, a bay and a walk strip")
		return
	var col := _box("cp_column", ps.column.at)
	var bay := _box("cp_colonnade_bay", ps.bay.at)
	var walk := _box("cp_walk_strip", ps.walk.at)
	var half := float(cp.interval_m) * 0.5
	var walk_m := float(cp.walk_m)
	print("    column %s, bay %s, walk %s" % [col, bay, walk])
	t.ok(col.size.y > 4.2 and col.size.y < 4.4, "the column is 4.3 m from plinth foot to abacus top (%.3f)" % col.size.y)
	t.ok(absf(col.position.y) < 0.01, "the column stands on the walk (foot at %.3f)" % col.position.y)
	t.ok(walk.end.y > 0.0 and walk.end.y < 0.02 and absf(walk.position.y) < 0.005, "the walk strip lies on the ground, its top %.3f m proud" % walk.end.y)
	var axis := col.get_center()
	t.ok(absf(axis.x + half) < 0.01 and absf(axis.z + walk_m) < 0.01, "the column stands at the interval's -x end on the column axis (%.3f, %.3f)" % [axis.x, axis.z])
	# the bay's beam is the part in front of the shop face's last 3 m: its soffit is the bay's lowest point out there
	var beam_front := bay.position.z
	var beam_back := beam_front + 0.75
	t.ok(absf((beam_front + beam_back) * 0.5 + walk_m) < 0.01, "the beam is centred on the column axis (%.3f to %.3f)" % [beam_front, beam_back])
	var soffit := _low_y("cp_colonnade_bay", ps.bay.at, -(walk_m - 0.3))
	t.ok(absf(soffit - col.end.y) < 0.01, "the abacus carries the beam: column top %.3f, beam soffit %.3f" % [col.end.y, soffit])
	t.ok(absf(soffit - float((ps.bay.beam_m as Array)[0])) < 0.01, "the beam soffit is where kits.json says (%.3f)" % soffit)
	t.ok(absf(bay.end.x - half) < 0.01 and absf(walk.end.x - half) < 0.01 and absf(walk.position.x + half) < 0.01, "the bay and walk span the 2.3 m interval")
	var past := float(ps.walk.get("past_axis_m", 0.0))
	t.ok(absf(walk.position.z + walk_m + past) < 0.01 and absf(walk.end.z) < 0.01, "the walk strip runs from the shop face to %.2f m past the column axis (%.3f to %.3f)" % [past, walk.position.z, walk.end.z])
	t.ok(walk.position.z <= col.position.z + 0.01, "the column's plinth stands wholly on the walk strip (plinth front %.3f, strip edge %.3f)" % [col.position.z, walk.position.z])
