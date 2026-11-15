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
