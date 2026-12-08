## The wire mass street strip on the look-dev stage (P2-1039): the asset id `electric_pole__strip_<state>` draws the
## strip of game/data/lookdev_wire_strip.json (tools/look/wire_strip.mjs, laid by tools/bake/areas/wire_mass.ts): three
## electric poles on the kerb line, two building fronts behind the walk, and every piece of the mass (the bundle and
## thin bays sheared pole to pole and pole to wall, the clamp clusters, the coils down the shafts), each the Blender bake
## of its kind in that wear state (lookdev_baked.gd), with the feeder pillar by the middle pole. The wire mass is judged
## as a street (decisions.md 2026-12-08 P2-840), never as a lone pole. The fronts are grey blockout (plaster, shutters,
## window recesses, chajjas: the family kits replace them; FOUR PHASE WORLD PLAN "Making"). Look-dev only.
extends RefCounted

const Baked := preload("res://scenes/lookdev/lookdev_baked.gd")
const PM := preload("res://world/props/prop_mesh.gd")
const Lib := preload("res://render/materials/material_library.gd")
const SUFFIX := "__strip_"
const DATA := "res://data/lookdev_wire_strip.json"
## The pole kind the strip stands on (its id prefix).
const POLE := "electric_pole"
## Where the feeder pillar stands from the middle pole's foot (m: west along the walk, back toward the fronts).
const BOX_AT := Vector3(-2.6, 0.0, -1.6)


## The wear state of a strip id, or "" when `id` is not one.
static func parse(id: String) -> String:
	if not id.begins_with(POLE + SUFFIX):
		return ""
	var st := id.substr((POLE + SUFFIX).length())
	return st if st in Baked.STATES else ""


## A piece's transform, as dressing.gd record_xf builds a street record's (a span: the chord as the basis x column,
## the sag as the y scale, z the yaw's).
static func piece_xf(p: Dictionary) -> Transform3D:
	var s := float(p.get("s", 1.0))
	var b := Basis(Vector3.UP, float(p.yaw)).scaled(Vector3(s, s, s))
	var sp: Variant = p.get("span")
	if sp is Array and (sp as Array).size() == 4:
		b = Basis(Vector3(float(sp[0]), float(sp[1]), float(sp[2])), Vector3(0.0, float(sp[3]), 0.0), b.z)
	return Transform3D(b, Vector3(float(p.x), float(p.y), float(p.z)))


## The strip as one node at the stage origin `o` ({} data: null with a warning). Returns {node, middle} (the middle
## pole's foot, which the stage frames its references by).
static func build(state: String, o: Vector3) -> Dictionary:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	if not d is Dictionary:
		push_warning("lookdev: %s does not parse (run node tools/look/wire_strip.mjs)" % DATA)
		return {}
	var root := Node3D.new()
	root.name = "WireStrip"
	root.position = o
	var cache := {}
	var poles: Array = d.poles
	for p: Dictionary in poles:
		var n := _piece(cache, POLE, state)
		if n != null:
			n.transform = Transform3D(Basis(Vector3.UP, atan2(-float(p.fx), -float(p.fz))), Vector3(float(p.x), float(p.y), float(p.z)))
			root.add_child(n)
	for p: Dictionary in d.pieces:
		var n := _piece(cache, str(p.k), state)
		if n == null:
			continue
		n.transform = piece_xf(p)
		# the wires cast no sun shadow, as in the street (kit_cables.gd SHADOW, P2-796: a strand's umbra is a blur a hand
		# wide, the shadow map drew hard dotted lines); the coil and riser low on the shaft keep theirs
		if str(p.get("role", "")) != "coil":
			for g: Node in n.find_children("*", "GeometryInstance3D", true, false):
				(g as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(n)
	var mid: Dictionary = poles[poles.size() / 2]
	var foot := Vector3(float(mid.x), float(mid.y), float(mid.z))
	var box := _piece(cache, "electric_box", state)
	if box != null:
		box.transform = Transform3D(Basis(Vector3.UP, PI), foot + BOX_AT)
		root.add_child(box)
	# the loaded originals were never in the tree: free them (their meshes and materials live on in the copies)
	for src: Variant in cache.values():
		if src != null:
			(src as Node).free()
	root.add_child(_ground(d))
	for f: Dictionary in d.fronts:
		root.add_child(_front(f))
	return {"node": root, "middle": o + foot}


## A bake's node, loaded once per kind and copied after.
static func _piece(cache: Dictionary, kind: String, state: String) -> Node3D:
	if not cache.has(kind):
		cache[kind] = Baked.load_node(kind, state)
	var src: Node3D = cache[kind]
	return src.duplicate() as Node3D if src != null else null


## The walk from the kerb strip back to the fronts (the stage's strip covers only its middle 14 m).
static func _ground(d: Dictionary) -> MeshInstance3D:
	var top := float(d.top)
	var m := PM.new()
	m.use("paving_footpath")
	m.box(Vector3(-32.0, -0.1, -6.0), Vector3(32.0, top - 0.004, 1.0), 0.0)
	m.use("concrete_cast")
	m.box(Vector3(-32.0, -0.1, 1.0), Vector3(32.0, top - 0.004, 1.15), 0.02)
	return _mi("strip_walk", m)


## One blockout front: its wall in painted plaster on the line, a shutter bay every 3.2 m at the ground floor, window
## recesses and a chajja at every upper floor, a parapet.
static func _front(f: Dictionary) -> MeshInstance3D:
	# (P2-1042) a front across the road faces -Z: built as a +Z front at the mirrored place, then turned half round
	var across := bool(f.get("across", false))
	var x0 := -float(f.x1) if across else float(f.x0)
	var x1 := -float(f.x0) if across else float(f.x1)
	var z := -float(f.z0) if across else float(f.z0)
	var y := float(f.y)
	var h := float(f.h)
	var m := PM.new()
	m.use("plaster_painted")
	m.box(Vector3(x0, y, z - 8.0), Vector3(x1, y + h, z - 0.25), 0.0)
	# the ground floor's piers between the shutters, flush with the line
	var bays := int(floor((x1 - x0) / 3.2))
	var w := (x1 - x0) / float(bays)
	for i in bays + 1:
		var px := x0 + w * float(i)
		m.box(Vector3(px - 0.22, y, z - 0.25), Vector3(px + 0.22, y + 3.6, z), 0.0)
	m.box(Vector3(x0, y + 3.6, z - 0.25), Vector3(x1, y + 4.0, z), 0.0)
	m.use("metal_painted_grey")
	for i in bays:
		var px := x0 + w * float(i)
		m.box(Vector3(px + 0.22, y, z - 0.25), Vector3(px + w - 0.22, y + 3.0, z - 0.2), 0.0)
	# upper floors: window recesses (dark), a chajja slab over each, the wall face flush
	var floors := int(floor((h - 4.0) / 3.1))
	for k in floors:
		var fy := y + 4.0 + 3.1 * float(k)
		m.use("plaster_painted")
		m.box(Vector3(x0, fy, z - 0.25), Vector3(x1, fy + 3.1, z - 0.05), 0.0)
		m.use("metal_painted_dark")
		for i in bays:
			var px := x0 + w * float(i) + w * 0.5
			m.box(Vector3(px - 0.7, fy + 0.9, z - 0.05), Vector3(px + 0.7, fy + 2.5, z - 0.035), 0.0)
		m.use("concrete_cast")
		m.box(Vector3(x0, fy + 2.75, z - 0.05), Vector3(x1, fy + 2.88, z + 0.55), 0.0)
	m.use("plaster_painted")
	m.box(Vector3(x0, y + h, z - 0.25), Vector3(x1, y + h + 0.9, z - 0.05), 0.0)
	var mi := _mi("strip_front", m)
	if across:
		mi.transform = Transform3D(Basis(Vector3.UP, PI), Vector3.ZERO)
	return mi


static func _mi(name: String, m: PM) -> MeshInstance3D:
	var mesh := m.mesh()
	for k in mesh.get_surface_count():
		var sid := mesh.surface_get_name(k)
		if Lib.entry(sid).has("surface"):
			mesh.surface_set_material(k, Lib.surface(sid))
	var mi := MeshInstance3D.new()
	mi.name = name
	mi.mesh = mesh
	return mi
