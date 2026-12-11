## The library props (P2-155): every kind of the golden street list has one definition (its kind script), its code
## build is the model the intake took in (the same triangles per level as game/assets/library/<kind>/asset.json, so a
## change to a build without a new intake fails here), stands on the ground at its base centre, draws only library
## materials, carries chamfers, and is drawn by the game from the intake's model with library materials on every slot.
extends RefCounted

const Kinds := preload("res://world/props/prop_kinds.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const Placer := preload("res://world/props/prop_placer.gd")
const Lib := preload("res://render/materials/material_library.gd")
const Finish := preload("res://world/props/prop_finish.gd")

var t: RefCounted
var tree: SceneTree


func _asset(id: String) -> Dictionary:
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://assets/library/%s/asset.json" % id))
	return j if j is Dictionary else {}


## (P2-1012) How many surfaces of a mesh draw a Blender-made model's own baked material (prop_baked.gdshader).
func _own_surfaces(mesh: Mesh) -> int:
	var n := 0
	for sf in mesh.get_surface_count():
		var m := mesh.surface_get_material(sf) as ShaderMaterial
		if m != null and m.shader == PropLib.OWN_SHADER:
			n += 1
	return n


## (P2-776) The asset library's entries of the kinds (harness/data/asset_library.json, beside the game folder), by id.
func _library() -> Dictionary:
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(ProjectSettings.globalize_path("res://").path_join("../harness/data/asset_library.json")))
	var out := {}
	if j is Dictionary:
		for k: Variant in (j as Dictionary).get("kinds", []):
			if k is Dictionary:
				out[str(k.get("id", ""))] = k
	return out


func test_every_kind_has_one_definition() -> void:
	# the 30 kinds of the golden street list and the Red Fort board, a face of road_sign's build (P2-310)
	# (P2-747) the four shop-house facade pieces; (P2-772) the stall market's five stall_tarp variants and each one shut
	t.ok(Kinds.IDS.size() == 51, "the 30 kinds of the golden street list, the Red Fort board, the trim test bay, 4 facade pieces, 10 stall variants, the TSR stand board, the subway entry, the stand lamp and 2 door goods (%d)" % Kinds.IDS.size())
	var lib := _library()
	t.ok(not lib.is_empty(), "the asset library reads (harness/data/asset_library.json)")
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
		# (P2-776) one id once in the list, one entry in the asset library (the intake judges a model against it), and
		# the way it stands said the same in both: the kind's PIVOT and the entry's spec.pivot
		t.ok(Kinds.IDS.count(id) == 1, "%s: listed once in prop_kinds.gd IDS (%d)" % [id, Kinds.IDS.count(id)])
		var entry: Dictionary = lib.get(id, {})
		t.ok(not entry.is_empty(), "%s: an entry in harness/data/asset_library.json" % id)
		# (a parametric entry is fitted to its data, no free pivot: its bay pieces stand by the builder's own rule)
		if str(entry.get("class", "")) != "parametric":
			var want := str((entry.get("spec", {}) as Dictionary).get("pivot", Kinds.GROUND_PIVOT))
			t.ok(want == str(info.pivot), "%s: the library's spec.pivot (%s) is the kind's PIVOT (%s)" % [id, want, info.pivot])


func test_builds_are_the_models_the_intake_took_in() -> void:
	for id: String in Kinds.IDS:
		var info := Kinds.info(id)
		if not bool(info.code):
			continue
		var s := Kinds.script_of(id)
		var a := _asset(id)
		# (P2-1004) a kind with a Blender-made model keeps its code model's record as `code` (the bake's low)
		var want: Array = ((a.get("code", a) as Dictionary).get("measured", {}) as Dictionary).get("tris", [])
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
		var c := box.get_center()
		# (the intake's rule: within a tenth of the footprint, at least 5 cm)
		var tol := maxf(0.05, maxf(box.size.x, box.size.z) * 0.1)
		var pivot := str(info.pivot)
		t.ok(pivot == Kinds.GROUND_PIVOT or pivot == Kinds.WALL_BAY_PIVOT, "%s: it stands on the ground or hangs on a wall bay (PIVOT %s)" % [id, pivot])
		if pivot == Kinds.WALL_BAY_PIVOT:
			# (P2-776) a facade piece hangs on a kit bay (tools/assets/intake_lib.mjs WALL_BAY_PIVOT): the bay's foot
			# centre on the wall face, its back on the wall, no part more than 0.6 m below the foot
			t.ok(absf(c.x) < tol, "%s: the pivot at the bay's foot centre (x %.3f)" % [id, c.x])
			t.ok(box.end.z >= -0.06 and box.end.z <= 0.35, "%s: the back on the wall face (z %.3f, -0.06 to 0.35)" % [id, box.end.z])
			t.ok(box.position.y >= -0.6, "%s: hangs at most 0.6 m below the bay's foot (y %.3f)" % [id, box.position.y])
		else:
			t.ok(absf(box.position.y) < 0.02, "%s: the base on the ground (y %.3f)" % [id, box.position.y])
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


## (P2-264) A baked kind's levels carry their atlas and are drawn with their maps (LIB_BAKE); a cut panel's slot with
## its cut map (LIB_CUT); the variants are the library's own shader with the layer defined, never a copy.
func test_baked_and_cut_kinds_draw_their_maps() -> void:
	var baked := 0
	for id: String in Kinds.IDS:
		var info := Kinds.info(id)
		var bake: Dictionary = info.bake
		var cut: Dictionary = info.cut
		if bake.is_empty() and cut.is_empty():
			continue
		var k := PropLib.kind(id)
		if k.is_empty():
			t.ok(false, "%s: the model is in the library" % id)
			continue
		# (P2-1004) a Blender-made model draws its own baked maps instead (test_blender_made_kinds_draw_their_own_maps)
		if bool(k.get("own", false)):
			continue
		for lod: int in bake.get("lods", []):
			baked += 1
			var mesh: Mesh = k.lods[lod]
			for part: String in ["n", "m"]:
				t.ok(ResourceLoader.exists(Kinds.map_path(id, lod, part)), "%s: level %d's %s map is beside the model" % [id, lod, part])
			var on := 0
			for sf in mesh.get_surface_count():
				var m := mesh.surface_get_material(sf) as ShaderMaterial
				var sid := str(Lib.describe(m).get("id", "")) if m != null else ""
				if m != null and Lib.entry(sid).has("surface"):
					t.ok(mesh.surface_get_format(sf) & Mesh.ARRAY_FORMAT_TEX_UV2 != 0, "%s: level %d surface %d has its atlas (UV2)" % [id, lod, sf])
					# (P2-156) a slot the BAKE skips (a two sided tarp, clean cloth) keeps its plain surface
					if sid in (bake.get("skip", []) as Array):
						t.ok(not m.shader.code.contains("#define LIB_BAKE"), "%s: level %d surface %d (%s, skipped) draws plain" % [id, lod, sf, sid])
						continue
					t.ok(m.shader.code.contains("#define LIB_BAKE") and m.get_shader_parameter("bake_n") is Texture2D, "%s: level %d surface %d draws its baked maps" % [id, lod, sf])
					on += 1
			t.ok(on > 0, "%s: level %d has a baked library surface" % [id, lod])
		if not cut.is_empty():
			t.ok(ResourceLoader.exists(Kinds.map_path(id, -1, "cut")), "%s: its cut map is beside the model" % id)
			var found := false
			for lod: int in cut.get("lods", []):
				var mesh: Mesh = k.lods[lod]
				for sf in mesh.get_surface_count():
					var m := mesh.surface_get_material(sf) as ShaderMaterial
					if m != null and m.shader.code.contains("#define LIB_CUT"):
						found = m.get_shader_parameter("cut_tex") is Texture2D
			t.ok(found, "%s: the panel draws its cut map" % id)
	t.ok(baked >= 3, "the baked kinds' levels (%d)" % baked)
	t.ok(Lib.variant("LIB_BAKE").code.replace("#define LIB_BAKE\n#define LIB_BASIS\n", "") == Lib.SURFACE.code, "the bake variant is the library shader with its layer defined")


## (P2-1004) A kind whose intake took in a Blender-made model (<kind>_baked.glb, asset.json source blender_bake or
## blender_model) draws it with its own baked maps (prop_baked.gdshader): every textured slot of every level, its wear
## states beside it, tagged with the slot's library id; the code model's record stays as `code`.
func test_blender_made_kinds_draw_their_own_maps() -> void:
	var own := 0
	for id: String in Kinds.IDS:
		if not ResourceLoader.exists(Kinds.baked_path(id)):
			continue
		own += 1
		var a := _asset(id)
		t.ok(str(a.get("source", "")) in ["blender_bake", "blender_model"], "%s: the baked model came through the intake as a Blender maker (%s)" % [id, a.get("source", "")])
		t.ok(a.has("code"), "%s: asset.json keeps the code model's record" % id)
		var k := PropLib.kind(id, true)
		t.ok(bool(k.get("own", false)) and (k.lods as Array).size() == 3, "%s: drawn from its baked model, three levels" % id)
		if k.is_empty():
			continue
		for lod in (k.lods as Array).size():
			var mesh: Mesh = k.lods[lod]
			for sf in mesh.get_surface_count():
				# (P2-842) a lamp's lens slot (emit_*) draws the library's lens material, lit at night, never the baked atlas
				var sname := (mesh as ArrayMesh).surface_get_name(sf) if mesh is ArrayMesh else ""
				if sname.begins_with("emit_"):
					var lm := mesh.surface_get_material(sf)
					t.ok(lm != null and not (lm is ShaderMaterial and (lm as ShaderMaterial).shader == PropLib.OWN_SHADER), "%s: level %d lens %s draws the lens material" % [id, lod, sname])
					continue
				var m := mesh.surface_get_material(sf) as ShaderMaterial
				t.ok(m != null and m.shader == PropLib.OWN_SHADER, "%s: level %d surface %d draws its own baked material" % [id, lod, sf])
				if m == null:
					continue
				t.ok(m.get_shader_parameter("albedo_new") is Texture2D and m.get_shader_parameter("albedo_old") is Texture2D, "%s: level %d surface %d has its wear albedos" % [id, lod, sf])
				t.ok(int(m.get_shader_parameter("states")) == 3 and bool(m.get_shader_parameter("has_rough")), "%s: three wear states with roughness" % id)
				t.ok(bool(m.get_shader_parameter("has_normal")), "%s: level %d surface %d has its baked normal" % [id, lod, sf])
				t.ok(Lib.entry(str(Lib.describe(m).get("id", ""))).size() > 0, "%s: level %d surface %d is tagged with a library id" % [id, lod, sf])
	# (round 2: the handcart at the 2048 px cap is under its texel spec, so the intake refused it)
	t.ok(own >= 2, "the Blender-made kinds in the library (%d: bollard_striped, barricade_water_red)" % own)
	# the wear state of a prop is fixed by its place, and the street holds every state near the shares
	t.ok(PropLib.wear_state(Vector3(12.3, 0.0, -40.1)) == PropLib.wear_state(Vector3(12.3, 0.0, -40.1)), "the same place gives the same wear state")
	var counts := [0, 0, 0]
	for i in 3000:
		counts[PropLib.wear_state(Vector3(float(i % 97) * 1.7, 0.0, float(i / 97) * 2.3))] += 1
	for s in 3:
		var share := float(counts[s]) / 3000.0
		t.ok(absf(share - float(PropLib.WEAR_SHARE[s])) < 0.05, "wear state %s share %.3f near %.2f" % [PropLib.WEAR_STATES[s], share, PropLib.WEAR_SHARE[s]])
	t.ok(is_equal_approx(PropLib.wear_custom(2).r, 1.0) and is_equal_approx(PropLib.wear_custom(1).r, 0.5) and PropLib.wear_custom(0).r == 0.0, "the custom data picks the state (red 0, 0.5, 1)")


## (P2-1004 round 2) The street draws a Blender-made model only once the kind is approved (game/data/props_baked.json)
## or asked for (--props-baked): a blocked kind with a baked glb places its code model; the look-dev stage's wear item
## and a request place the bake.
func test_a_blocked_kind_with_a_bake_places_the_code_model() -> void:
	# a kind with a bake the street does not draw: cc_lamp_heritage waits for the owner's yes on hero streets (P2-1012;
	# barricade and bollard are listed since P2-1007, handcart and lamp_street_pole since P2-1012)
	var id := "cc_lamp_heritage"
	t.ok(ResourceLoader.exists(Kinds.baked_path(id)), "%s has a baked model beside the code model" % id)
	PropLib.set_baked_request(PackedStringArray())
	t.ok(not PropLib.baked_allowed(id), "%s is not listed, so the street does not draw its bake" % id)
	var k := PropLib.kind(id)
	t.ok(not bool(k.get("own", true)), "the street's %s is the code model" % id)
	var codes := 0
	for mesh: Mesh in k.lods:
		for sf in mesh.get_surface_count():
			var m := mesh.surface_get_material(sf) as ShaderMaterial
			if m != null and m.shader != PropLib.OWN_SHADER:
				codes += 1
	t.ok(codes > 0 and k.lods.size() == 3, "its levels draw the library's code materials (%d surfaces)" % codes)
	var root := Node3D.new()
	tree.root.add_child(root)
	var props := Placer.place(root, [{"id": id, "xf": Transform3D.IDENTITY}, {"id": id, "xf": Transform3D(Basis.IDENTITY, Vector3(3, 0, 0)), "wear": "old"}])
	var mmis: Array[MultiMeshInstance3D] = []
	for c: Node in props.get_children():
		if c is MultiMeshInstance3D:
			mmis.append(c as MultiMeshInstance3D)
	t.ok(mmis.size() == 6, "two groups of three levels (%d)" % mmis.size())
	var plain: MultiMeshInstance3D = mmis[0] if mmis.size() == 6 else null
	var asked: MultiMeshInstance3D = mmis[3] if mmis.size() == 6 else null
	t.ok(plain != null and not plain.multimesh.use_custom_data and _own_surfaces(plain.multimesh.mesh) == 0, "a placed %s with no request draws the code model" % id)
	t.ok(asked != null and asked.multimesh.use_custom_data, "the look-dev stage's wear item carries its state (%s)" % (asked.name if asked != null else "none"))
	if asked != null:
		# (a lamp's lens slot draws the library's lens material, so any surface, not the first, shows the bake)
		t.ok(_own_surfaces(asked.multimesh.mesh) > 0, "the look-dev stage's wear item draws the bake (%d surfaces)" % _own_surfaces(asked.multimesh.mesh))
		# (the headless test renderer keeps no MultiMesh custom data, so the state itself is shown by the look-dev sheet)
	root.free()
	PropLib.set_baked_request(PackedStringArray([id]))
	t.ok(bool(PropLib.kind(id).get("own", false)), "--props-baked=%s draws the bake in the street (the CP trial's request)" % id)
	PropLib.set_baked_request(PackedStringArray())


## P2-301, WORLD_LOGIC.md "Coplanar layers": no level of a kind has two faces within a layer step (4 mm) in one plane
## (prop_finish.gd; the exporter refuses them), except the kinds on its debt list, which must still have one (a kind
## that is clean leaves the list).
func test_builds_have_no_faces_within_a_layer_step() -> void:
	for id: String in Kinds.IDS:
		var info := Kinds.info(id)
		if not bool(info.code):
			continue
		var both := Finish.two_sided(info.opts)
		var faults := 0
		var first := ""
		for lod in (info.lod_m as Array).size():
			var f := Finish.faults((Kinds.script_of(id).call("build", lod) as RefCounted).call("mesh"), both, Finish.GAP, 1)
			if not f.is_empty() and first == "":
				first = "level %d: %s" % [lod, Finish.describe(f[0])]
			faults += f.size()
		if Finish.DEBT.has(id):
			t.ok(faults > 0, "%s: on the mesh finish debt list (%s) and still has a fault; clean now, so take it off" % [id, Finish.DEBT[id]])
		else:
			t.ok(faults == 0, "%s: no two faces within %.0f mm in one plane (%s)" % [id, Finish.GAP * 1000.0, first])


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


## (P2-867) The median fence's welded mesh reads at 10 m: its kind draws the mesh as a see-through screen whose far
## panel keeps its covered share by alpha (never a dither), with thicker wires; any other fence (the plot edge pass)
## keeps the plot fence shader as it was.
func test_the_median_fence_mesh_keeps_its_far_cover() -> void:
	var opts: Dictionary = (Kinds.info("cc_median_fence").get("opts", {}) as Dictionary).get("plot_fence", {})
	var m := PropLib.material("plot_fence", opts) as ShaderMaterial
	t.ok(m != null and m.shader == PropLib.SCREEN_SHADER, "the median mesh is the see-through screen")
	t.ok(absf(float(m.get_shader_parameter("wire_w")) - 0.09) < 1e-5, "the median mesh wire is thicker (%s)" % m.get_shader_parameter("wire_w"))
	t.ok(float(m.get_shader_parameter("cover_keep")) >= 0.3, "a far median panel keeps its share of covered area (%s)" % m.get_shader_parameter("cover_keep"))
	t.ok(not m.shader.code.contains("FRAGCOORD") and not m.shader.code.contains("ALPHA_HASH"), "no screen dither or hashed alpha")
	var d := PropLib.material("plot_fence", {"kind": 3}) as ShaderMaterial
	t.ok(d.shader == PropLib.FENCE_SHADER, "other fences keep the plot fence shader")
