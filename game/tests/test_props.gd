## The library props (P2-155): every kind of the golden street list has one definition (its kind script), its code
## build is the model the intake took in (the same triangles per level as game/assets/library/<kind>/asset.json, so a
## change to a build without a new intake fails here), stands on the ground at its base centre, draws only library
## materials, carries chamfers, and is drawn by the game from the intake's model with library materials on every slot.
extends RefCounted

const Kinds := preload("res://world/props/prop_kinds.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const Placer := preload("res://world/props/prop_placer.gd")
const Lib := preload("res://render/materials/material_library.gd")

var t: RefCounted
var tree: SceneTree


func _asset(id: String) -> Dictionary:
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://assets/library/%s/asset.json" % id))
	return j if j is Dictionary else {}


func test_every_kind_has_one_definition() -> void:
	t.ok(Kinds.IDS.size() == 15, "the first 15 kinds of the golden street list (%d)" % Kinds.IDS.size())
	for id: String in Kinds.IDS:
		var info := Kinds.info(id)
		t.ok(not info.is_empty(), "%s: a kind script in world/props/kinds" % id)
		var ends: Array = info.lod_m
		var ok := ends.size() == 3
		for k in range(1, ends.size()):
			ok = ok and float(ends[k]) > float(ends[k - 1])
		t.ok(ok, "%s: three levels, each ending further out (%s)" % [id, ends])
		t.ok((info.shadow as Array).size() == ends.size(), "%s: a shadow setting per level" % id)
		t.ok(ResourceLoader.exists(Kinds.model_path(id)), "%s: the intake's model is in the library" % id)


func test_builds_are_the_models_the_intake_took_in() -> void:
	for id: String in Kinds.IDS:
		var info := Kinds.info(id)
		if not bool(info.code):
			continue
		var s := Kinds.script_of(id)
		var a := _asset(id)
		var want: Array = (a.get("measured", {}) as Dictionary).get("tris", [])
		var got := []
		for lod in (info.lod_m as Array).size():
			got.append(int((s.call("build", lod) as RefCounted).call("tris")))
		var same := want.size() == got.size()
		for k in got.size():
			same = same and int(want[k]) == int(got[k])
		t.ok(same, "%s: the build has the intake's triangles per level (build %s, intake %s): rerun node tools/assets/props_build.mjs after a change" % [id, got, want])


func test_builds_stand_on_the_ground_and_draw_library_materials() -> void:
	for id: String in Kinds.IDS:
		var info := Kinds.info(id)
		if not bool(info.code):
			continue
		var b: RefCounted = Kinds.script_of(id).call("build", 0)
		var box: AABB = b.call("bounds")
		t.ok(absf(box.position.y) < 0.02, "%s: the base on the ground (y %.3f)" % [id, box.position.y])
		var c := box.get_center()
		# (the intake's rule: within a tenth of the footprint, at least 5 cm)
		var tol := maxf(0.05, maxf(box.size.x, box.size.z) * 0.1)
		t.ok(absf(c.x) < tol and absf(c.z) < tol, "%s: the pivot at the base centre (%.3f, %.3f)" % [id, c.x, c.z])
		for mid: String in (b.call("ids") as PackedStringArray):
			t.ok(Lib.has(mid), "%s: slot %s is a library material" % [id, mid])
		# softened edges: a hard surface kind has faces at angles other than the box faces (chamfers, bevels, turned
		# profiles); FIDELITY_BAR row 8
		var mesh: ArrayMesh = b.call("mesh")
		var slanted := 0
		var total := 0
		for k in mesh.get_surface_count():
			for n: Vector3 in (mesh.surface_get_arrays(k)[Mesh.ARRAY_NORMAL] as PackedVector3Array):
				total += 1
				var a := n.abs()
				if maxf(a.x, maxf(a.y, a.z)) < 0.98:
					slanted += 1
		t.ok(total > 0 and slanted > 0, "%s: chamfered or turned faces (%d of %d normals off the box axes)" % [id, slanted, total])


func test_the_game_draws_the_intake_models_with_library_materials() -> void:
	for id: String in Kinds.IDS:
		var k := PropLib.kind(id)
		t.ok(not k.is_empty() and (k.lods as Array).size() == 3, "%s: three drawn levels from the model" % id)
		if k.is_empty():
			continue
		var unknown := PackedStringArray()
		for mesh: Mesh in k.lods:
			for s in mesh.get_surface_count():
				var d := Lib.describe(mesh.surface_get_material(s))
				if str(d.get("id", "")) == "":
					unknown.append(str(s))
		t.ok(unknown.is_empty(), "%s: every slot of every level draws a library material (unknown: %s)" % [id, ", ".join(unknown)])
		var col: Dictionary = Kinds.info(id).collision
		if not col.is_empty():
			t.ok(k.shape != null, "%s: the model's collision shape (%s)" % [id, col.get("shape", "")])


func test_the_placer_draws_one_multimesh_per_kind_and_level() -> void:
	var root := Node3D.new()
	tree.root.add_child(root)
	var items := [
		{"id": "cc_bollard_octagonal", "xf": Transform3D(Basis.IDENTITY, Vector3(0, 0, 0))},
		{"id": "cc_bollard_octagonal", "xf": Transform3D(Basis.IDENTITY, Vector3(2, 0, 0))},
		{"id": "road_sign", "xf": Transform3D(Basis.IDENTITY, Vector3(6, 0, 0))},
	]
	var props := Placer.place(root, items)
	var mm := 0
	var bodies := 0
	var instances := 0
	for c: Node in props.get_children():
		if c is MultiMeshInstance3D:
			mm += 1
			instances += (c as MultiMeshInstance3D).multimesh.instance_count
			t.ok(str(c.name).begins_with("props_"), "a drawn level is named props_<kind>_lod<n> (%s)" % c.name)
		elif c is StaticBody3D:
			bodies += 1
	t.ok(mm == 6, "two kinds, three levels each: 6 MultiMeshes (%d)" % mm)
	t.ok(instances == 9, "each level holds its kind's instances (%d)" % instances)
	t.ok(bodies == 3, "a body per prop with a collision shape (%d)" % bodies)
	var lod1 := props.get_node("props_cc_bollard_octagonal_lod1") as MultiMeshInstance3D
	var ends: Array = Kinds.info("cc_bollard_octagonal").lod_m
	t.ok(is_equal_approx(lod1.visibility_range_begin, float(ends[0])) and is_equal_approx(lod1.visibility_range_end, float(ends[1])), "level 1 draws from the end of level 0 to its own end")
	root.free()
