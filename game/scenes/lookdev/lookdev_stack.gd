## A stacked facade of one bay piece on the look-dev stage (P2-1060): the asset id `<kind>__stack_<state>` draws the
## Blender bake of a storey bay (lookdev_baked.gd, from harness/reports/blender_bake/<kind>/, in that wear state) as
## COLS bays across by ROWS storeys, each bay stepped by its own LOD0 width and height, so a piece that only reads as
## part of a building (the K3 office bay: its floor band carried at its head, band over window ribbon over band) is
## judged as it stands on a slab front. Look-dev only. (P2-850) A ground kind with STACK_STEP (the parked two-wheelers)
## stands in COLS by ROWS parking rows instead, side by side and back, as a kerb's bikes stand.
## (P2-968) A kind with VARY (a repeated piece that varies per instance from one mesh) draws the game's material
## (prop_library.gd own_material_from, prop_baked.gdshader) with this bake's wear states, each bay with the state asked
## and its own variation code from its place (prop_library.gd vary_custom, as mass_pieces.gd gives a placed piece), so
## the stack shows the variation the game gives. A plain plaster mass stands behind the bays (MASS_M deep), as the
## building's mass stands behind its pieces in the game, so a facade piece is never seen hanging in the air.
extends RefCounted

const Baked := preload("res://scenes/lookdev/lookdev_baked.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")
const SUFFIX := "__stack_"
const COLS := 3
const ROWS := 3
const MASS_M := 5.0
const MASS_COLOUR := Color(0.62, 0.57, 0.48)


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
	# (P2-850) a ground kind parked in rows (a two-wheeler's STACK_STEP: across, back in metres) stands COLS side by
	# side by ROWS deep on the stage, with no building mass behind it
	var sc := Kinds.script_of(kind)
	var ground: Array = sc.get_script_constant_map().get("STACK_STEP", []) if sc != null else []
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
			if ground.size() == 2:
				n.position = Vector3((float(c) - float(COLS - 1) * 0.5) * float(ground[0]), 0.0, float(r) * float(ground[1]))
			if not maps.is_empty():
				# one block: one tint for the whole stack (as one mass in the game)
				_dress(n, kind, PropLib.vary_custom(Baked.STATES.find(state), n.position, absi(hash(kind))), maps, mats)
			root.add_child(n)
	if ground.size() != 2:
		root.add_child(_mass(box, step))
	return root


## The building's plain plaster mass behind the stacked bays: from the shell (the bays' origin plane) MASS_M back, the
## stack's width and height, as the game's mass under its pieces (kit_recipe.gd).
static func _mass(box: AABB, step: Vector2) -> Node3D:
	var w := step.x * float(COLS)
	var h := step.y * float(ROWS)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = MASS_COLOUR
	mat.roughness = 0.95
	var root := Node3D.new()
	root.name = "Mass"
	# the bays' front is -Z (their wall face 0.2 m out of the shell at z 0): the mass runs back into +Z, and two thin
	# returns close the shell to 5 mm behind the end bays' wall face (never in its plane), so the side views show no slot
	for part: Array in [[Vector3(w, h, MASS_M), Vector3(0.0, 0.0, MASS_M * 0.5 + 0.001)],
			[Vector3(0.02, h, 0.195), Vector3(-w * 0.5 + 0.01, 0.0, -0.0975)], [Vector3(0.02, h, 0.195), Vector3(w * 0.5 - 0.01, 0.0, -0.0975)]]:
		var bm := BoxMesh.new()
		bm.size = part[0]
		bm.material = mat
		var mi := MeshInstance3D.new()
		mi.mesh = bm
		mi.position = (part[1] as Vector3) + Vector3(0.0, box.position.y + h * 0.5, 0.0)
		root.add_child(mi)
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


## (P2-968) One bay drawn with the game's material of each textured slot (shared across the stack in `mats`), its code
## (wear state and variation, prop_library.gd vary_custom) set per mesh as the instance uniform the game's custom data
## stands for.
static func _dress(n: Node3D, kind: String, code: Color, maps: Dictionary, mats: Dictionary) -> void:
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
			mi.set_instance_shader_parameter("code", Vector4(code.r, code.g, code.b, code.a))
