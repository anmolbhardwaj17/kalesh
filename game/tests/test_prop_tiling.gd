## Tiling slots of a Blender-made prop in the game (P2-1056, prop_library.gd _dress_own, tiling_of, tiling_material,
## prop_baked_tiling.gdshader): a glTF material with extras kalesh_tiling (blender_bake.mjs stampTiling) reaches Godot as
## the material's "extras" meta and draws its surface set on UV2 times the baked occlusion and normal on UV; a slot with
## no tiling record draws exactly as before (the same prop_baked material own_material gives, or the library material);
## a set the library lacks falls back to the library surface.
extends RefCounted

const PropLib := preload("res://world/props/prop_library.gd")

var t
var tree: SceneTree

const KIND := "no_such_kind_p2_1056"


func _tex(c: Color) -> ImageTexture:
	var img := Image.create(4, 4, false, Image.FORMAT_RGBA8)
	img.fill(c)
	return ImageTexture.create_from_image(img)


## A baked slot as the glb import gives it: the atlas albedo (unique slot) or none (tiling slot), normal and occlusion.
func _src(name: String, albedo: bool, extras := {}) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.resource_name = name
	if albedo:
		m.albedo_texture = _tex(Color(0.5, 0.4, 0.3))
	m.normal_enabled = true
	m.normal_texture = _tex(Color(0.5, 0.5, 1.0))
	m.ao_enabled = true
	m.ao_texture = _tex(Color.WHITE)
	m.roughness = 0.7
	if not extras.is_empty():
		m.set_meta("extras", extras)
	return m


func _mesh(mats: Array) -> ArrayMesh:
	var mesh := ArrayMesh.new()
	for m: Material in mats:
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3.ZERO, Vector3(1, 0, 0), Vector3(0, 0, 1)])
		a[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2.ZERO, Vector2(1, 0), Vector2(0, 1)])
		a[Mesh.ARRAY_TEX_UV2] = PackedVector2Array([Vector2.ZERO, Vector2(0.5, 0), Vector2(0, 0.5)])
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		mesh.surface_set_material(mesh.get_surface_count() - 1, m)
	return mesh


func test_untiled_slots_draw_exactly_as_before() -> void:
	# the unique atlas slot, a lens and a library surface with no albedo texture: none names a tiling set
	var own_src := _src("metal_painted", true)
	var lens_src := _src("emit_glow", false)
	var lib_src := _src("concrete_precast", false)
	var mesh := _mesh([own_src, lens_src, lib_src])
	PropLib._dress_own(mesh, KIND)
	var own := mesh.surface_get_material(0) as ShaderMaterial
	t.ok(own != null and own.shader == PropLib.OWN_SHADER, "a textured slot draws prop_baked.gdshader, as before")
	t.ok(own == PropLib.own_material(KIND, "metal_painted", own_src), "the very material own_material gives (cached per kind and slot)")
	t.ok(own.get_shader_parameter("albedo_new") == own_src.albedo_texture and int(own.get_shader_parameter("states")) == 1, "its own albedo, one state (no wear maps beside a test kind)")
	t.ok(own.get_shader_parameter("normal_tex") == own_src.normal_texture and bool(own.get_shader_parameter("has_ao")), "its baked normal and occlusion")
	var lens := mesh.surface_get_material(1)
	t.ok(lens == PropLib.material("emit_glow", {}, lens_src), "a lens keeps the library's lens material")
	var lib := mesh.surface_get_material(2)
	t.ok(lib == PropLib.material("concrete_precast", {}, lib_src), "an untextured library slot keeps its library surface")
	for k in mesh.get_surface_count():
		var m := mesh.surface_get_material(k) as ShaderMaterial
		t.ok(m == null or m.shader != PropLib.TILING_SHADER, "surface %d: no tiling shader without a kalesh_tiling record" % k)


func test_tiling_slot_draws_its_set_with_the_baked_maps() -> void:
	var rec := {"kalesh_tiling": {"set": "sheet_corrugated", "tile_m": 2, "px_per_m": 512, "uv": 1}}
	var src := _src("kit_metal", false, rec)
	t.ok(PropLib.tiling_of(src).get("set", "") == "sheet_corrugated", "the extras meta names the set")
	t.ok(PropLib.tiling_of(_src("kit_metal", false)).is_empty(), "no extras: no tiling record")
	t.ok(PropLib.tiling_of(_src("kit_metal", false, {"other": 1})).is_empty(), "other extras: no tiling record")
	var mesh := _mesh([_src("metal_painted", true), src])
	PropLib._dress_own(mesh, KIND)
	var m := mesh.surface_get_material(1) as ShaderMaterial
	t.ok(m != null and m.shader == PropLib.TILING_SHADER, "the tiling slot draws prop_baked_tiling.gdshader")
	var maps := PropLib.set_maps("sheet_corrugated")
	for part: String in ["albedo", "normal", "orm"]:
		var tex: Texture2D = m.get_shader_parameter("set_" + part)
		t.ok(tex != null and tex == maps.get(part), "the set's %s (game/assets/surfaces/sheet_corrugated/%s.webp)" % [part, part])
		t.ok(tex != null and tex.get_width() == 1024 and tex.get_image().has_mipmaps(), "%s: 1024 px with mipmaps (a 2 m tile at 512 px a metre)" % part)
	t.ok(m.get_shader_parameter("normal_tex") == src.normal_texture and bool(m.get_shader_parameter("has_normal")), "times the baked normal on UV")
	t.ok(m.get_shader_parameter("ao_tex") == src.ao_texture and bool(m.get_shader_parameter("has_ao")), "times the baked occlusion on UV")
	var mean: Vector3 = m.get_shader_parameter("set_mean")
	var want := Color.html("#737573").srgb_to_linear()
	t.ok(absf(mean.x - want.r) < 0.002 and absf(mean.z - want.b) < 0.002, "the set's mean albedo in linear (%s)" % mean)
	t.ok(str(m.get_meta(PropLib.Lib.META, "")) == "kit_metal", "tagged with the slot's library id")
	t.ok((mesh.surface_get_material(0) as ShaderMaterial).shader == PropLib.OWN_SHADER, "the unique slot beside it still draws prop_baked")
	var code := FileAccess.get_file_as_string("res://world/props/prop_baked_tiling.gdshader")
	t.ok(code.contains("UV2") and code.contains("texture(ao_tex, UV)") and code.contains("texture(normal_tex, UV)"), "the shader reads the set on UV2 and the bake on UV")


func test_a_missing_set_falls_back_to_the_library_surface() -> void:
	var src := _src("concrete_precast", false, {"kalesh_tiling": {"set": "no_such_set_p2_1056", "tile_m": 2}})
	var mesh := _mesh([src])
	PropLib._dress_own(mesh, KIND)
	t.ok(mesh.surface_get_material(0) == PropLib.material("concrete_precast", {}, src), "the library surface, with a warning")


## The glTF path end to end: a material's extras in a glTF file (as stampTiling writes them) arrive as the "extras" meta,
## the tile UV (TEXCOORD_1) as UV2, and the slot dresses as a tiling slot.
func test_gltf_material_extras_reach_the_game() -> void:
	var pos := PackedFloat32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]).to_byte_array()
	var uv0 := PackedFloat32Array([0, 0, 1, 0, 0, 1]).to_byte_array()
	var uv1 := PackedFloat32Array([0, 0, 0.5, 0, 0, 0.5]).to_byte_array()
	var bin := PackedByteArray()
	bin.append_array(pos)
	bin.append_array(uv0)
	bin.append_array(uv1)
	var j := {
		"asset": {"version": "2.0"},
		"scene": 0, "scenes": [{"nodes": [0]}],
		"nodes": [{"name": "tiling_test_LOD0", "mesh": 0}],
		"meshes": [{"primitives": [{"attributes": {"POSITION": 0, "TEXCOORD_0": 1, "TEXCOORD_1": 2}, "material": 0}]}],
		"materials": [{"name": "kit_metal", "pbrMetallicRoughness": {"baseColorFactor": [0.17, 0.18, 0.17, 1]},
			"extras": {"kalesh_tiling": {"set": "sheet_corrugated", "tile_m": 2, "px_per_m": 512, "uv": 1}}}],
		"buffers": [{"byteLength": bin.size(), "uri": "data:application/octet-stream;base64," + Marshalls.raw_to_base64(bin)}],
		"bufferViews": [
			{"buffer": 0, "byteOffset": 0, "byteLength": pos.size()},
			{"buffer": 0, "byteOffset": pos.size(), "byteLength": uv0.size()},
			{"buffer": 0, "byteOffset": pos.size() + uv0.size(), "byteLength": uv1.size()},
		],
		"accessors": [
			{"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3", "min": [0, 0, 0], "max": [1, 0, 1]},
			{"bufferView": 1, "componentType": 5126, "count": 3, "type": "VEC2"},
			{"bufferView": 2, "componentType": 5126, "count": 3, "type": "VEC2"},
		],
	}
	var doc := GLTFDocument.new()
	var st := GLTFState.new()
	var err := doc.append_from_buffer(JSON.stringify(j).to_utf8_buffer(), "", st)
	t.ok(err == OK, "the glTF loads (%d)" % err)
	if err != OK:
		return
	var root := doc.generate_scene(st)
	var mi := root.find_child("tiling_test_LOD0", true, false) as MeshInstance3D
	t.ok(mi != null, "its mesh")
	if mi == null:
		root.free()
		return
	var mesh := mi.mesh
	t.ok(mesh.surface_get_format(0) & Mesh.ARRAY_FORMAT_TEX_UV2 != 0, "TEXCOORD_1 is UV2")
	var src := mesh.surface_get_material(0)
	t.ok(PropLib.tiling_of(src).get("set", "") == "sheet_corrugated", "the material's extras meta carries kalesh_tiling (%s)" % (src.get_meta("extras", null) if src != null else null))
	PropLib._dress_own(mesh, "gltf_" + KIND)
	var m := mesh.surface_get_material(0) as ShaderMaterial
	t.ok(m != null and m.shader == PropLib.TILING_SHADER, "the imported slot dresses as a tiling slot")
	root.free()
