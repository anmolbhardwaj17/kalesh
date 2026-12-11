## A Blender bake on the look-dev stage (P2-830, tools/assets/blender_bake.mjs): the asset id `<kind>__bake` draws the
## baked model harness/reports/blender_bake/<kind>/<kind>.glb (LOD0, its own baked albedo, normal and occlusion) and
## `<kind>__bake_<state>` the same with a wear state's maps (<kind>_albedo_<state>.png, <kind>_roughness_<state>.png;
## P2-826), so the bake is judged beside the kind's library model (`--compare <kind>`) before it goes through the
## intake. Loaded at runtime with GLTFDocument (the bake lives outside res://, nothing is imported into the project).
## Look-dev only: the game draws a kind from the library model the intake wrote.
extends RefCounted

const PropLib := preload("res://world/props/prop_library.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")
const Lib := preload("res://render/materials/material_library.gd")
const SUFFIX := "__bake"
const STATES := ["new", "used", "old"]


## {kind, state} of a bake id ("" state: the glb's own maps), or {} when `id` is not one.
static func parse(id: String) -> Dictionary:
	var i := id.find(SUFFIX)
	if i <= 0:
		return {}
	var rest := id.substr(i + SUFFIX.length())
	var state := ""
	if rest.begins_with("_") and rest.substr(1) in STATES:
		state = rest.substr(1)
	elif rest != "":
		return {}
	return {"kind": id.substr(0, i), "state": state}


## The bake folder of a kind (absolute).
static func dir_of(kind: String) -> String:
	return ProjectSettings.globalize_path("res://").path_join("../harness/reports/blender_bake").path_join(kind).simplify_path()


## The baked model's LOD0 as a node (null with a warning when the bake is missing or does not load).
static func load_node(kind: String, state: String) -> Node3D:
	var dir := dir_of(kind)
	var f := dir.path_join("%s.glb" % kind)
	if not FileAccess.file_exists(f):
		push_warning("lookdev: no bake of %s at %s (run node tools/assets/blender_bake.mjs %s)" % [kind, f, kind])
		return null
	var doc := GLTFDocument.new()
	var st := GLTFState.new()
	if doc.append_from_file(f, st) != OK:
		push_warning("lookdev: %s does not load" % f)
		return null
	var root := doc.generate_scene(st) as Node3D
	if root == null:
		return null
	# LOD0 only: the other levels, the collision bodies and the markers go
	# (a freed body's children are in the list too: they are skipped once their parent is gone)
	for v: Variant in root.find_children("*", "", true, false):
		if not is_instance_valid(v):
			continue
		var n := v as Node
		if n is CollisionObject3D or (n is MeshInstance3D and not String(n.name).ends_with("_LOD0")):
			n.free()
	if state != "":
		_wear(root, dir, kind, state)
	_tiling(root, dir, kind, state)
	_lenses(root, kind)
	return root


## (P2-1056) The tiling slots (material extras kalesh_tiling, blender_bake.mjs TILING) draw their surface set on UV2
## times the baked occlusion and normal on UV through prop_library.gd tiling_material, the game's own path, with this
## bake's atlas albedo and roughness of the wear state (the glb's own atlas when no state is asked).
static func _tiling(root: Node, dir: String, kind: String, state: String) -> void:
	var a := _tex(dir.path_join("%s_albedo_%s.png" % [kind, state] if state != "" else "%s_albedo.png" % kind))
	var r := _tex(dir.path_join("%s_roughness_%s.png" % [kind, state])) if state != "" else null
	var wear := {"albedo": [a] if a != null else [], "rough": [r] if a != null else []}
	for n: Node in root.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		for k in mi.mesh.get_surface_count():
			var src := mi.mesh.surface_get_material(k) as BaseMaterial3D
			var tl := PropLib.tiling_of(src)
			if tl.is_empty():
				continue
			var key := "lookdev|%s|%s|%s|%s" % [kind, state, src.resource_name, Time.get_ticks_usec()]
			var m := PropLib.tiling_material(key, src.resource_name, src, tl, wear)
			if m != null:
				mi.set_surface_override_material(k, m)


## (P2-842) The lens slots (emit_*) draw the library's lens material, as prop_library.gd gives a baked kind in the
## game (lit at night by set_night), with the kind's OPTS for the slot (a globe's milky body), never the baked atlas;
## so does a kept library slot with no baked albedo (P2-867, the fence net).
static func _lenses(root: Node, kind: String) -> void:
	var sc := Kinds.script_of(kind)
	var opts_all: Dictionary = sc.get_script_constant_map().get("OPTS", {}) if sc != null else {}
	for n: Node in root.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		for k in mi.mesh.get_surface_count():
			var src := mi.mesh.surface_get_material(k)
			var id := src.resource_name if src != null else ""
			# (P2-867) a kept library slot (blender_bake.mjs KEEP_SLOTS: the fence net) has no baked albedo and draws the
			# library's shader with the kind's OPTS, as in the game (prop_library.gd _dress_own)
			var kept := src is BaseMaterial3D and (src as BaseMaterial3D).albedo_texture == null and PropLib.tiling_of(src).is_empty() and Lib.entry(id).size() > 0
			if not id.begins_with("emit_") and not kept:
				continue
			var m := PropLib.material(id, opts_all.get(id, {}), src)
			if m != null:
				mi.set_surface_override_material(k, m)


## Puts a wear state's albedo and roughness on every surface of the model.
static func _wear(root: Node, dir: String, kind: String, state: String) -> void:
	var a := _tex(dir.path_join("%s_albedo_%s.png" % [kind, state]))
	var r := _tex(dir.path_join("%s_roughness_%s.png" % [kind, state]))
	if a == null:
		push_warning("lookdev: no wear state %s for %s (bake with --wear)" % [state, kind])
		return
	for n: Node in root.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		for k in mi.mesh.get_surface_count():
			var src := mi.get_active_material(k) as StandardMaterial3D
			if src == null:
				continue
			var m := src.duplicate() as StandardMaterial3D
			m.albedo_texture = a
			m.albedo_color = Color.WHITE
			if r != null:
				m.roughness = 1.0
				m.roughness_texture = r
				m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
			mi.set_surface_override_material(k, m)


static func _tex(path: String) -> ImageTexture:
	if not FileAccess.file_exists(path):
		return null
	var img := Image.load_from_file(path)
	if img == null:
		return null
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)
