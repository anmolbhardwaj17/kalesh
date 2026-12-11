## A stacked facade of one bay piece on the look-dev stage (P2-1060): the asset id `<kind>__stack_<state>` draws the
## Blender bake of a storey bay (lookdev_baked.gd, from harness/reports/blender_bake/<kind>/, in that wear state) as
## COLS bays across by ROWS storeys, each bay stepped by its own LOD0 width and height, so a piece that only reads as
## part of a building (the K3 office bay: its floor band carried at its head, band over window ribbon over band) is
## judged as it stands on a slab front. Look-dev only.
## (P2-968) A kind with VARY (a repeated piece that varies per instance from one mesh) draws the game's material
## (prop_library.gd own_material_from, prop_baked.gdshader) with this bake's wear states, each bay with the state asked
## and its own seed from its place (prop_library.gd vary_seed, as mass_pieces.gd gives a placed piece), so the stack
## shows the variation the game gives.
extends RefCounted

const Baked := preload("res://scenes/lookdev/lookdev_baked.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")
const SUFFIX := "__stack_"
const COLS := 3
const ROWS := 3


## {kind, state} of a stack id, or {} when `id` is not one.
static func parse(id: String) -> Dictionary:
	var i := id.find(SUFFIX)
	if i <= 0:
		return {}
	var state := id.substr(i + SUFFIX.length())
	if not state in Baked.STATES:
		return {}
	return {"kind": id.substr(0, i), "state": state}


## The merged local box of a loaded bake's meshes (its LOD0: the loader frees the other levels).
static func _box(n: Node3D) -> AABB:
	var box := AABB()
	var first := true
	for v: Node in n.find_children("*", "MeshInstance3D", true, false):
		var mi := v as MeshInstance3D
		# (not in the tree yet: the transform up to n by hand)
		var xf := Transform3D.IDENTITY
		var p: Node = mi
		while p != n and p is Node3D:
			xf = (p as Node3D).transform * xf
			p = p.get_parent()
		var b := xf * mi.get_aabb()
		box = b if first else box.merge(b)
		first = false
	return box


## The stack as one node, the bottom row on the origin, centred on x (null with a warning when the bake is missing).
static func build(kind: String, state: String) -> Node3D:
	var probe := Baked.load_node(kind, state)
	if probe == null:
		push_warning("lookdev: no bake of %s to stack" % kind)
		return null
	var box := _box(probe)
	probe.free()
	var step := Vector2(box.size.x, box.size.y)
	if step.x <= 0.01 or step.y <= 0.01:
		push_warning("lookdev: the bake of %s has no size to stack by" % kind)
		return null
	var root := Node3D.new()
	root.name = "Stack_%s" % kind
	var vary: Dictionary = Kinds.info(kind).get("vary", {})
	var maps := _maps(kind) if not vary.is_empty() else {}
	var mats := {}
	for r in ROWS:
		for c in COLS:
			var n := Baked.load_node(kind, "" if not maps.is_empty() else state)
			if n == null:
				continue
			n.position = Vector3((float(c) - float(COLS - 1) * 0.5) * step.x, float(r) * step.y, 0.0)
			if not maps.is_empty():
				_dress(n, kind, Baked.STATES.find(state), PropLib.vary_seed(n.position), maps, mats)
			root.add_child(n)
	return root


## (P2-968) The bake's wear states' albedo and roughness ({albedo: [Texture2D], rough: [Texture2D]} in STATES order), or
## {} when the bake has no wear states (the stack then draws the look-dev materials as before).
static func _maps(kind: String) -> Dictionary:
	var dir := Baked.dir_of(kind)
	var albedo: Array[Texture2D] = []
	var rough: Array[Texture2D] = []
	for st: String in Baked.STATES:
		var a := Baked._tex(dir.path_join("%s_albedo_%s.png" % [kind, st]))
		if a == null:
			return {}
		albedo.append(a)
		rough.append(Baked._tex(dir.path_join("%s_roughness_%s.png" % [kind, st])))
	if rough.has(null):
		rough.clear()
	return {"albedo": albedo, "rough": rough}


## (P2-968) One bay drawn with the game's material of each textured slot (shared across the stack in `mats`), its wear
## state and its seed set per mesh as the instance uniforms the game's custom data stands for.
static func _dress(n: Node3D, kind: String, state: int, seed: float, maps: Dictionary, mats: Dictionary) -> void:
	for v: Node in n.find_children("*", "MeshInstance3D", true, false):
		var mi := v as MeshInstance3D
		var own := false
		for k in mi.mesh.get_surface_count():
			var src := mi.mesh.surface_get_material(k) as BaseMaterial3D
			if src == null or src.albedo_texture == null or src.resource_name.begins_with("emit_"):
				continue
			var id := src.resource_name
			if not mats.has(id):
				var albedo: Array[Texture2D] = []
				albedo.assign(maps["albedo"])
				var rough: Array[Texture2D] = []
				rough.assign(maps["rough"])
				mats[id] = PropLib.own_material_from(kind, id, src, albedo, rough)
			mi.set_surface_override_material(k, mats[id])
			own = true
		if own:
			mi.set_instance_shader_parameter("state", maxi(state, 0))
			mi.set_instance_shader_parameter("seed", seed)
