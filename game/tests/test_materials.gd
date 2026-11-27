## The material library (P2-083): the registry is sound, every world shader file is in it, every tile material has
## a library material, and the library's surfaces carry what their entries say.
extends RefCounted

const Lib := preload("res://render/materials/material_library.gd")
const TileMesh := preload("res://world/systems/tile_mesh.gd")
const RoadLook := preload("res://render/road_look.gd")
const DIR := "res://render/styles/"

var t: RefCounted
var tree: SceneTree


func test_registry_is_sound() -> void:
	var d := Lib.data()
	t.ok(d.has("materials") and (d.materials as Dictionary).size() >= 40, "the registry lists the materials")
	var problems := Lib.problems(d)
	t.ok(problems.is_empty(), "the registry has no problems: %s" % ", ".join(problems))
	# the pure check does catch a bad entry
	var bad := {"materials": {
		"a": {"class": "wall", "family": "x", "detail": "procedural", "depth": "bump", "wear": ["dust"]},
		"b": {"class": "metal", "family": "x", "detail": "procedural", "depth": "none", "wear": []},
		"c": {"class": "emitter", "family": "x", "exempt": "a lamp's lens, a light emitter"},
	}, "shaders": {"res://x.gdshader": "nope"}}
	var found := Lib.problems(bad)
	t.ok(found.size() == 4, "a wall with no contact mask, no depth, no wear and a dangling shader rule are found (%d): %s" % [found.size(), ", ".join(found)])


func test_every_world_shader_is_registered() -> void:
	var d := Lib.data()
	var known: Dictionary = (d.shaders as Dictionary).duplicate()
	for k: String in d.get("not_world", {}):
		known[k] = true
	var missing := PackedStringArray()
	for path in _shaders("res://"):
		if path.begins_with("res://bench/") or path.begins_with("res://tests/"):
			continue
		if not known.has(path):
			missing.append(path)
	t.ok(missing.is_empty(), "every shader file is a library entry or listed as not a world surface: %s" % ", ".join(missing))


func test_every_tile_material_has_a_library_material() -> void:
	var none := PackedStringArray()
	for name: String in TileMesh.COLORS:
		var id := Lib.tile(name)
		if id == "" or not Lib.has(id):
			none.append(name)
	t.ok(none.is_empty(), "every bake tile material maps to a library id: %s" % ", ".join(none))
	t.ok(Lib.tile("footpath", true) == "ground_footway", "with the plots cover a footpath is the footway paving")
	t.ok(Lib.tile("footpath") == "paving_footpath", "without it, the library's own pavers")


func test_surface_materials() -> void:
	Lib.reset()
	var a := Lib.surface("metal_galvanised")
	t.ok(a != null and a == Lib.surface("metal_galvanised"), "one shared material per id")
	t.ok(Lib.surface("metal_galvanised", {"contact": 0}) != a, "options make their own material")
	t.ok(Lib.id_of(a) == "metal_galvanised", "a library surface knows its id")
	var d := Lib.describe(a)
	t.ok(d.depth == "bump" and "edge" in d.wear and "contact" in d.wear, "and what layers it carries")
	t.ok(int(a.get_shader_parameter("kind")) == 5 and int(a.get_shader_parameter("contact_mode")) == 1, "its uniforms come from the registry")
	t.ok(a.get_shader_parameter("lib_noise") is Texture2D, "with the library noise")
	t.ok(Lib.surface("road_asphalt") == null, "an entry another shader family draws has no library surface")
	# floors read their seams from the plots cover once there is one
	var f := Lib.surface("paving_footpath")
	t.ok(int(f.get_shader_parameter("contact_mode")) == 0, "no cover image: no seam data")
	var img := ImageTexture.create_from_image(Image.create(2, 2, false, Image.FORMAT_RGBA8))
	Lib.set_cover(img, Vector4(1, 2, 3, 4))
	t.ok(int(f.get_shader_parameter("contact_mode")) == 3 and f.get_shader_parameter("cover_rect") == Vector4(1, 2, 3, 4), "the cover reaches the floors already made")
	Lib.set_detail(0.0)
	t.near(float(a.get_shader_parameter("detail")), 0.0, 1e-6, "the A/B switch reaches every surface")
	Lib.reset()
	t.ok(Lib.describe(StandardMaterial3D.new()).id == "", "a plain material is unknown to the library")
	t.ok(Lib.describe(Lib.tag(StandardMaterial3D.new(), "wood_plank")).id == "wood_plank", "a tag names it")


## A monument's coursing comes from the library shader, one grid (P2-083 fix round): the India Gate stone carries its
## courses and its yaw, the kit's plain stone none.
func test_monument_courses() -> void:
	Lib.reset()
	var opts: Dictionary = (Lib.LANDMARK_STONE_OPTS["india_gate"] as Dictionary).duplicate()
	opts["course_yaw"] = 1.25
	var m := Lib.surface("kit_stone", opts)
	var c: Vector4 = m.get_shader_parameter("courses")
	t.ok(c.is_equal_approx(Vector4(0.95, 1.9, 0.014, 1.5)), "India Gate courses 0.95 m by 1.9 m blocks from 1.5 m: %s" % c)
	t.near(float(m.get_shader_parameter("course_yaw")), 1.25, 1e-6, "turned with the recipe's yaw")
	var plain: Vector4 = Lib.surface("kit_stone").get_shader_parameter("courses")
	t.ok(plain.x == 0.0, "the kit's plain stone draws pieces, no courses")
	Lib.reset()


func test_the_look_gives_tile_stand_ins_library_materials() -> void:
	Lib.reset()
	var st: RefCounted = _style("stylised_b", "afternoon")
	var stand_ins := TileMesh.stand_ins()
	var flat := PackedStringArray()
	for name: String in stand_ins:
		# the roads are the road look's (road_b, its own tests); lawns get the lawn shader from the world stream
		if name == TileMesh.OTHER or RoadLook.handles(name) or name == "lawn" or name == "moat":
			continue
		var m: Material = st.material_for(stand_ins[name])
		if m == null or m is StandardMaterial3D:
			flat.append(name)
		elif m is ShaderMaterial and Lib.id_of(m) == "":
			flat.append(name + " (unregistered)")
	t.ok(flat.is_empty(), "no tile material draws as a flat colour in look B: %s" % ", ".join(flat))
	var wall: ShaderMaterial = st.material_for(stand_ins["wall"])
	t.ok(Lib.id_of(wall) == "plaster_painted", "a tile wall is library plaster")
	var tagged := StandardMaterial3D.new()
	Lib.tag(tagged, "metal_painted")
	t.ok(Lib.id_of(st.material_for(tagged)) == "metal_painted", "a stand-in a system tagged gets its library material")
	Lib.reset()


## The audit fails a flat colour or a surface with no wear outside the named exception list (P2-083 step 2,
## criterion 2): the judge of game/debug/material_probe.gd on fixture materials. The same fixtures are measured on a
## real frame by the scenario material_audit (the probe's `fixture` option).
func test_audit_fails_flat_colour_and_no_wear_fixtures() -> void:
	var Probe: GDScript = load("res://debug/material_probe.gd")
	var kinds := func(list: Array, with_debt: bool) -> Array:
		var out := []
		for j: Dictionary in list:
			if bool(j.debt) == with_debt:
				out.append(str(j.kind))
		return out
	# a plain StandardMaterial3D the library does not know: a flat colour
	var plain := StandardMaterial3D.new()
	t.ok(Probe._plain(plain), "a StandardMaterial3D with no texture can only be a flat colour")
	var found: Array = Probe.judge(Lib.describe(plain), true, 0.0, 400, true, 30, Probe.FLAT)
	t.ok("flat" in kinds.call(found, false) and not "flat" in kinds.call(found, true), "a flat colour surface fails: %s" % [found])
	# a library material that measures flat up close fails too, whatever the registry says it carries
	var good := {"id": "x", "class": "wall", "detail": "procedural", "depth": "bump", "wear": ["contact", "streak"], "exempt": "", "debt": {}}
	t.ok(Probe.judge(good, false, 0.03, 400, true, 30, Probe.FLAT).is_empty(), "a surface with detail, depth, wear and contact passes")
	t.ok("flat" in kinds.call(Probe.judge(good, false, 0.004, 400, true, 30, Probe.FLAT), false), "the same surface measured flat fails")
	# no wear layer
	var bare := good.duplicate()
	bare["wear"] = []
	found = Probe.judge(bare, false, 0.03, 400, true, 30, Probe.FLAT)
	t.ok("no_wear" in kinds.call(found, false), "a surface with no wear layer fails: %s" % [found])
	# only the named list lets anything through: an exception, or a gap the registry lists as debt (reported, not failed)
	var lamp := {"id": "emit", "class": "emitter", "exempt": "light emitter: a lamp's lens", "wear": [], "depth": "none", "debt": {}}
	t.ok(Probe.judge(lamp, true, 0.0, 400, true, 30, Probe.FLAT).is_empty(), "a named exception is no problem")
	var owed := bare.duplicate()
	owed["debt"] = {"wear": "follow-up named"}
	found = Probe.judge(owed, false, 0.03, 400, true, 30, Probe.FLAT)
	t.ok("no_wear" in kinds.call(found, true) and not "no_wear" in kinds.call(found, false), "a listed debt is reported as debt")
	t.ok("no_contact" in kinds.call(found, false), "and does not excuse another missing layer (the contact mask)")
	# too little of the frame to judge: nothing
	t.ok(Probe.judge(bare, false, -1.0, 0, false, 30, Probe.FLAT).is_empty(), "a material under the block count is not judged")
	# the registry's own check: a library surface may not claim a contact mask it cannot draw
	var claim := {"materials": {"w": {"class": "wall", "family": "lib_surface", "detail": "procedural", "depth": "bump", "wear": ["contact"], "surface": {"kind": 3, "contact": 0}}}}
	t.ok(Lib.problems(claim).size() == 1, "a contact mask with no contact mode is a registry problem: %s" % ", ".join(Lib.problems(claim)))


## (P2-521) The audit's code view of foliage runs the foliage shader itself (code_shader.gd): its tree level fold and
## leaf cut stay, it draws unshaded, and the code colour is the last line of its fragment().
func test_the_foliage_code_view_keeps_its_own_shader() -> void:
	var CodeShader: GDScript = load("res://debug/code_shader.gd")
	var src: Shader = load("res://world/vegetation/foliage.gdshader")
	var m := ShaderMaterial.new()
	m.shader = src
	t.ok(CodeShader.wants(m), "a foliage material takes its code from its own shader")
	t.ok(not CodeShader.wants(StandardMaterial3D.new()), "a plain material does not")
	var code: String = CodeShader.derive(src.code)
	t.ok(code.contains("lod_keep(") and code.contains("ALPHA_SCISSOR_THRESHOLD"), "the level fold and the leaf cut stay")
	var rm := RegEx.create_from_string("render_mode\\s+([^;]*);").search(code)
	t.ok(rm != null and rm.get_string(1).contains("unshaded") and not rm.get_string(1).contains("diffuse_"), "unshaded: %s" % (rm.get_string(1) if rm != null else "none"))
	var tail := code.rfind("mp_lin(mp_code.x)")
	var frag := code.find("void fragment()")
	t.ok(frag > 0 and tail > frag and code.substr(tail).strip_edges().count("}") == 1, "the code colour is written last in fragment()")
	var mat: ShaderMaterial = CodeShader.material(m, Vector2(0.2, 0.0), 220.0)
	t.ok(mat.get_shader_parameter("lod_near_m") == m.get_shader_parameter("lod_near_m") and mat.get_shader_parameter("mp_code") == Vector2(0.2, 0.0), "the uniforms and the code are set")


## Step 2: the kits' stand-ins are library kinds, tagged with their options.
func test_kit_stand_ins_are_library_kinds() -> void:
	Lib.reset()
	for id: String in ["kit_structure", "kit_stone", "kit_limewash", "kit_ballast"]:
		t.ok(Lib.surface(id) != null, "%s is a library surface" % id)
	t.ok(int(Lib.surface("kit_structure").get_shader_parameter("kind")) == 10, "the structures' masonry is picked by the vertex colour")
	t.ok(int(Lib.surface("kit_structure").get_shader_parameter("contact_mode")) == 4, "with the contact grime up from each piece's foot")
	var st: RefCounted = _style("stylised_b", "afternoon")
	var a := StandardMaterial3D.new()
	Lib.tag(a, "kit_structure", {"wear": 0.75})
	var b := StandardMaterial3D.new()
	Lib.tag(b, "kit_structure", {"wear": 0.38})
	var ma: ShaderMaterial = st.material_for(a)
	var mb: ShaderMaterial = st.material_for(b)
	t.ok(Lib.id_of(ma) == "kit_structure" and ma != mb, "a tagged stand-in gets its library material, one per set of options")
	t.near(float(ma.get_shader_parameter("wear")), 0.75, 1e-6, "with the wear it was tagged with")
	t.ok(Lib.describe(st.material_for(Lib.tag(StandardMaterial3D.new(), "kit_stone"))).depth == "bump", "landmark stone has its depth layer")
	# P2-314: the Lal Mandir's limewash carries its near layer (brush, damp, flaking at the foot) to the shader
	var spec: Array = Lib.LANDMARK_SURFACE["jain_temple"]
	var lw: ShaderMaterial = st.material_for(Lib.tag(StandardMaterial3D.new(), str(spec[0]), (spec[1] as Dictionary).duplicate()))
	var lime: Variant = lw.get_shader_parameter("lime")
	t.ok(lime is Vector4 and lime.x > 0.0 and lime.y > 0.0 and lime.z > 0.0, "the Lal Mandir limewash has its brush, damp and flaking layer: %s" % str(lime))
	t.ok(Lib.surface("kit_limewash").get_shader_parameter("lime") == Vector4.ZERO, "a plain limewash keeps the layer off")
	Lib.reset()


## Step 2: a kit box is chamfered and its pieces carry their foot for the contact grime.
func test_kit_mesh_soft_boxes_and_seams() -> void:
	var KitMesh: GDScript = load("res://world/landmarks/kit_mesh.gd")
	var hard: RefCounted = KitMesh.new()
	hard.box(Vector3(0, 0.5, 0), Vector3(1, 1, 1), Color.WHITE)
	var soft: RefCounted = KitMesh.new()
	soft.soft = true
	soft.seams = true
	soft.push(Transform3D(Basis.IDENTITY, Vector3(0, 2.0, 0)))
	soft.box(Vector3(0, 0.5, 0), Vector3(1, 1, 1), Color.WHITE)
	soft.box(Vector3(3, 0.03, 0), Vector3(1, 0.06, 1), Color.WHITE)
	soft.pop()
	t.ok(int(hard.triangles) == 10 and int(soft.triangles) == 10 + 16 + 4 + 10, "a soft box adds its chamfers and corners (%d), a thin slab stays square" % soft.triangles)
	var arr: Array = soft.arrays_of("main")["matte"]
	var uv: PackedVector2Array = arr[Mesh.ARRAY_TEX_UV]
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	t.ok(uv.size() == v.size(), "every vertex carries its piece's foot")
	var feet := {}
	var lo := INF
	var hi := -INF
	for i in v.size():
		feet[snappedf(uv[i].y, 0.001)] = true
		lo = minf(lo, v[i].y)
		hi = maxf(hi, v[i].y)
		if uv[i].x < 0.5:
			feet["none"] = true
	t.ok(feet.size() == 1 and feet.has(2.0), "the foot of both boxes is the height they stand on: %s" % [feet.keys()])
	t.near(lo, 2.0, 1e-5, "the soft box keeps its size (bottom)")
	t.near(hi, 3.0, 1e-5, "and its top")
	# the stand-in sink's soft box: closed, the same size, clockwise front faces
	var Prims: GDScript = load("res://scenes/standin/prims.gd")
	var sb: Array = Prims.soft_box_arrays(Vector3(2, 1, 0.3), 0.018)
	var sv: PackedVector3Array = sb[Mesh.ARRAY_VERTEX]
	var sn: PackedVector3Array = sb[Mesh.ARRAY_NORMAL]
	var si: PackedInt32Array = sb[Mesh.ARRAY_INDEX]
	var box := AABB(sv[0], Vector3.ZERO)
	for p in sv:
		box = box.expand(p)
	t.ok(box.size.is_equal_approx(Vector3(2, 1, 0.3)), "the sink's soft box keeps its size: %s" % box.size)
	var wrong := 0
	for k in range(0, si.size(), 3):
		var fn := (sv[si[k + 1]] - sv[si[k]]).cross(sv[si[k + 2]] - sv[si[k]])
		if fn.dot(sn[si[k]]) >= 0.0:
			wrong += 1
	t.ok(si.size() / 3 == 12 + 24 + 8 and wrong == 0, "44 triangles, every one clockwise seen from outside (%d wrong)" % wrong)


func _style(id: String, light: String) -> RefCounted:
	return load(DIR + id + ".gd").new(load(DIR + id + ".tres"), load(DIR + "light_" + light + ".tres"))


func _shaders(dir: String) -> PackedStringArray:
	var out := PackedStringArray()
	var d := DirAccess.open(dir)
	if d == null:
		return out
	for f in d.get_files():
		if f.ends_with(".gdshader"):
			out.append(dir.path_join(f))
	for sub in d.get_directories():
		if sub.begins_with("."):
			continue
		out.append_array(_shaders(dir.path_join(sub)))
	return out
