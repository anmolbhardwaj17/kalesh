## The prop library at runtime (P2-155, docs/ARCHITECTURE.md "Props"): what the game draws for a library kind is the
## model the asset intake wrote (game/assets/library/<kind>/<kind>.glb, tools/assets/intake.mjs), never a mesh made
## inline. kind(id) loads it once and answers its levels (meshes with their library materials), the far end of each
## level and its shadow setting (from the kind script, prop_kinds.gd), its collision shape and its size. A material
## slot of the model is a library id (game/data/materials.json); the slot gets that id's material:
##   a lib_surface entry      material_library.gd surface(id, the kind's OPTS[id])
##   emit_lamp_head           the street lamp lens shader (dull by day, set_night() lights it)
##   plot_fence               the plot fence shader (OPTS: kind, panel_h)
##   print_sign               lib_print.gdshader with the slot's own image (the lettering of a board or plate)
##   foliage_scan, bark_scan  the scanned leaf and bark shader with the slot's own images (CC0 plants)
## Static and main thread only (materials are made at setup).
extends RefCounted

const Kinds := preload("res://world/props/prop_kinds.gd")
const Lib := preload("res://render/materials/material_library.gd")
const HEAD_SHADER := preload("res://render/shaders/lamp_head.gdshader")
const FENCE_SHADER := preload("res://world/plots/fence.gdshader")
const PRINT_SHADER := preload("res://render/materials/lib_print.gdshader")
const SCAN_SHADER := preload("res://world/props/foliage_scan.gdshader")
const NOISE := "res://world/kits/textures/kit_noise.png"

static var _kinds := {}
static var _heads: Array[ShaderMaterial] = []
static var _night := 0.0


## A library kind: {id, lods: [Mesh], lod_m: [far end per level], shadow: [bool], shape: Shape3D or null,
## shape_xf: Transform3D, aabb: AABB of level 0}; {} when the kind has no model yet (the intake has not passed it).
static func kind(id: String) -> Dictionary:
	if _kinds.has(id):
		return _kinds[id]
	var info := Kinds.info(id)
	var path := Kinds.model_path(id)
	if info.is_empty() or not ResourceLoader.exists(path):
		push_warning("prop library: %s has no model (run node tools/assets/props_build.mjs or the intake)" % id)
		_kinds[id] = {}
		return {}
	var scene := load(path) as PackedScene
	var root := scene.instantiate()
	var lods := []
	var shape: Shape3D = null
	var shape_xf := Transform3D.IDENTITY
	for lod in (info.lod_m as Array).size():
		var mi := root.find_child("%s_LOD%d" % [id, lod], true, false) as MeshInstance3D
		if mi == null:
			break
		var mesh: Mesh = mi.mesh
		_dress(mesh, info.opts)
		lods.append(mesh)
	for cs: Node in root.find_children("*", "CollisionShape3D", true, false):
		shape = (cs as CollisionShape3D).shape
		shape_xf = _rel(root, cs as Node3D)
		break
	var box := (lods[0] as Mesh).get_aabb() if not lods.is_empty() else AABB()
	root.free()
	var out := {"id": id, "lods": lods, "lod_m": (info.lod_m as Array).slice(0, lods.size()), "shadow": info.shadow, "shape": shape, "shape_xf": shape_xf, "aabb": box}
	_kinds[id] = out
	return out


## Lights or darkens every lamp lens of the props (0 day, 1 night), as the street lamps do.
static func set_night(night: float) -> void:
	_night = night
	for m in _heads:
		m.set_shader_parameter("energy", 0.0 if night < 0.05 else 2.0 + 4.0 * night)


static func _rel(root: Node, n: Node3D) -> Transform3D:
	var xf := Transform3D.IDENTITY
	var p: Node = n
	while p != null and p != root:
		if p is Node3D:
			xf = (p as Node3D).transform * xf
		p = p.get_parent()
	return xf


## Gives every surface of a level its library material (by the slot's name).
static func _dress(mesh: Mesh, opts: Dictionary) -> void:
	for k in mesh.get_surface_count():
		var src := mesh.surface_get_material(k)
		var id := src.resource_name if src != null else ""
		if id == "" and mesh is ArrayMesh:
			id = (mesh as ArrayMesh).surface_get_name(k)
		var m := material(id, opts.get(id, {}), src)
		if m != null:
			mesh.surface_set_material(k, m)


static var _cache := {}


## The material of a library id for a prop slot (shared per id and options; an image slot per image).
static func material(id: String, opts: Dictionary, src: Material = null) -> Material:
	var e := Lib.entry(id)
	if e.has("surface"):
		return Lib.surface(id, opts)
	var tex: Texture2D = null
	if src is BaseMaterial3D:
		tex = (src as BaseMaterial3D).albedo_texture
	var key := "%s|%s|%s" % [id, JSON.stringify(opts), str(tex.get_instance_id()) if tex != null else ""]
	if _cache.has(key):
		return _cache[key]
	var m := ShaderMaterial.new()
	match id:
		"emit_lamp_head":
			m.shader = HEAD_SHADER
			m.set_shader_parameter("energy", 0.0 if _night < 0.05 else 2.0 + 4.0 * _night)
			_heads.append(m)
		"plot_fence":
			m.shader = FENCE_SHADER
			m.set_shader_parameter("noise_tex", load(NOISE))
			m.set_shader_parameter("kind", int(opts.get("kind", 3)))
			m.set_shader_parameter("panel_h", float(opts.get("panel_h", 1.0)))
		"print_sign":
			m.shader = PRINT_SHADER
			m.set_shader_parameter("lib_noise", load(NOISE))
			m.set_shader_parameter("print_tex", tex)
			m.set_shader_parameter("tone2", _lin(opts.get("tone2", Color("#7a7a76"))))
			m.set_shader_parameter("wear", float(opts.get("wear", 0.5)))
			m.set_shader_parameter("fade", float(opts.get("fade", 0.3)))
			m.set_shader_parameter("sheen", float(opts.get("sheen", 0.0)))
			m.set_shader_parameter("rough", float(opts.get("rough", 0.55)))
		"foliage_scan", "bark_scan":
			m.shader = SCAN_SHADER
			m.set_shader_parameter("lib_noise", load(NOISE))
			m.set_shader_parameter("albedo_tex", tex)
			m.set_shader_parameter("part", 1 if id == "foliage_scan" else 0)
			m.set_shader_parameter("tint", _lin(opts.get("tint", Color.WHITE)))
		_:
			push_warning("prop library: no material for slot '%s'" % id)
			return src
	m.resource_name = "prop_%s" % id
	Lib.tag(m, id)
	_cache[key] = m
	return m


static func _lin(c: Variant) -> Color:
	var col: Color = c if c is Color else Color.html(str(c))
	return col.srgb_to_linear()
