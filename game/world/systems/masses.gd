## Streamed system: the plain building masses of the composite city's frame tiles (P2-475): the grey blockout that
## stands on every built up frame tile until its family kit lands. Read from game/world/tiles_frame/masses/ (written by
## tools/bake/areas/masses.mjs next to the frame set, not committed): per mass four corners, a foot, a flat roof and
## a grey shade. One mesh per tile (walls and roofs, vertex colours, one material: one draw call) and static bodies
## with a box per mass (a mass is a rectangle), so a player, a car or a ray stops at a mass like at any building.
## (P2-1009) The boxes go in bodies of at most CHUNK boxes, one body per attach or dispose step: a tile of 631 masses
## in one body was a 0.5 to 0.8 ms step (over the system's 0.4 ms), now each step stays near 0.1 ms. The shade is an
## sRGB grey (0.36 to 0.5: mid grey); read as linear it was 0.64 to 0.73 on screen and the masses read cream at
## midday. Off for a one-set index, when the masses are of another frame bake (a warning) and with
## `--style-off=masses`.
extends RefCounted

const DIR := "res://world/tiles_frame/masses/"
## Corner layout of a record: [family, y0, y1, shade, x0, z0, x1, z1, x2, z2, x3, z3] (tools/bake/areas/masses.ts).
const AT_XZ := 4
## The foot of a wall is this much darker than its top (a cheap ground contact on a plain grey box).
const FOOT_DARK := 0.78
const ROOF_DARK := 0.86
## Most boxes in one static body (one attach or dispose step each).
const CHUNK := 96

var id := "masses"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.4
var root: Node3D
var material: StandardMaterial3D
## id -> mass count of the frame tiles that have masses, and the composite's frame tiles (Vector2i keys).
var tiles := {}
var frame_keys := {}
## (P2-959) the index's family order: a record's first number indexes it (kit_recipe.gd reads it through mass_pieces.gd)
var families: Array = []
var bake_hash := ""
var live := 0
var masses := 0
var triangles := 0
var _space := RID()


func _init(parent: Node3D) -> void:
	root = parent
	material = StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	# (P2-1009) the record's shade is an sRGB grey: mid grey on screen, not the cream of a linear 0.43
	material.vertex_color_is_srgb = true
	material.roughness = 0.95
	material.metallic_specular = 0.2


## Reads the index; false (and nothing streams) when it is missing or made on another frame bake.
func setup(sets: Dictionary, frame_bake: String) -> bool:
	var f := DIR + "index.json"
	if sets.is_empty() or not FileAccess.file_exists(f):
		return false
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
	if typeof(d) != TYPE_DICTIONARY:
		return false
	bake_hash = str(d.get("bakeHash", ""))
	if frame_bake != "" and bake_hash != frame_bake:
		push_warning("masses: made on frame bake %s, the frame set is %s; rerun node tools/bake/areas/masses.mjs" % [bake_hash, frame_bake])
		return false
	tiles = d.get("tiles", {})
	families = d.get("families", [])
	for key: Vector2i in sets:
		if str(sets[key]) == "frame":
			frame_keys[key] = true
	return not tiles.is_empty()


func prepare(tile: Dictionary) -> Variant:
	var tid := "%d_%d" % [tile.key.x, tile.key.y]
	var part := {"mesh": null, "shapes": [], "xforms": [], "n": 0, "tris": 0, "node": null, "bodies": [], "next": 0}
	if not frame_keys.has(tile.key) or not tiles.has(tid):
		return part
	var path := DIR + "%s.json" % tid
	if not FileAccess.file_exists(path):
		return part
	var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(rec) != TYPE_DICTIONARY:
		return part
	var built := build(rec.get("m", []))
	part.mesh = built.mesh
	part.shapes = built.shapes
	part.xforms = built.xforms
	part.n = built.n
	part.tris = built.tris
	return part


## The mesh and the boxes of one tile's records (tile metres). Pure but for the resources it makes.
static func build(list: Array) -> Dictionary:
	var pos := PackedVector3Array()
	var nor := PackedVector3Array()
	var col := PackedColorArray()
	var shapes: Array[BoxShape3D] = []
	var xforms: Array[Transform3D] = []
	for m: Array in list:
		if m.size() < AT_XZ + 8:
			continue
		var y0 := float(m[1])
		var y1 := float(m[2])
		var s := float(m[3])
		var ring: Array[Vector2] = []
		for k in 4:
			ring.append(Vector2(float(m[AT_XZ + 2 * k]), float(m[AT_XZ + 2 * k + 1])))
		var c := (ring[0] + ring[1] + ring[2] + ring[3]) * 0.25
		var top := Color(s, s, s * 1.02)
		var foot := Color(s * FOOT_DARK, s * FOOT_DARK, s * FOOT_DARK * 1.02)
		for k in 4:
			var a := ring[k]
			var b := ring[(k + 1) % 4]
			var mid := (a + b) * 0.5
			var d := b - a
			var n := Vector3(d.y, 0.0, -d.x).normalized()
			if Vector2(n.x, n.z).dot(mid - c) < 0.0:
				n = -n
			var a0 := Vector3(a.x, y0, a.y)
			var b0 := Vector3(b.x, y0, b.y)
			var a1 := Vector3(a.x, y1, a.y)
			var b1 := Vector3(b.x, y1, b.y)
			_tri(pos, nor, col, [a0, a1, b1], [foot, top, top], n)
			_tri(pos, nor, col, [a0, b1, b0], [foot, top, foot], n)
		var r := Color(s * ROOF_DARK, s * ROOF_DARK, s * ROOF_DARK * 1.02)
		var p := [Vector3(ring[0].x, y1, ring[0].y), Vector3(ring[1].x, y1, ring[1].y), Vector3(ring[2].x, y1, ring[2].y), Vector3(ring[3].x, y1, ring[3].y)]
		_tri(pos, nor, col, [p[0], p[1], p[2]], [r, r, r], Vector3.UP)
		_tri(pos, nor, col, [p[0], p[2], p[3]], [r, r, r], Vector3.UP)
		# the collider: a box over the rectangle (front a to b, depth a to d)
		var u3 := Vector3(ring[1].x - ring[0].x, 0.0, ring[1].y - ring[0].y)
		var w3 := Vector3(ring[3].x - ring[0].x, 0.0, ring[3].y - ring[0].y)
		if u3.length() < 0.5 or w3.length() < 0.5:
			continue
		var ux := u3.normalized()
		var wz := ux.cross(Vector3.UP)
		var box := BoxShape3D.new()
		box.size = Vector3(u3.length(), y1 - y0, absf(w3.dot(wz)))
		shapes.append(box)
		xforms.append(Transform3D(Basis(ux, Vector3.UP, wz), Vector3(c.x, (y0 + y1) * 0.5, c.y)))
	var out := {"mesh": null, "shapes": shapes, "xforms": xforms, "n": list.size(), "tris": pos.size() / 3}
	if pos.is_empty():
		return out
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = pos
	arrays[Mesh.ARRAY_NORMAL] = nor
	arrays[Mesh.ARRAY_COLOR] = col
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	out.mesh = mesh
	return out


## One triangle facing `n`: Godot draws a clockwise triangle as its front, so the order is turned when the right hand
## normal of the corners points along `n`.
static func _tri(pos: PackedVector3Array, nor: PackedVector3Array, col: PackedColorArray, v: Array, c: Array, n: Vector3) -> void:
	var rh := ((v[1] as Vector3) - (v[0] as Vector3)).cross((v[2] as Vector3) - (v[0] as Vector3))
	var order := [0, 2, 1] if rh.dot(n) > 0.0 else [0, 1, 2]
	for i: int in order:
		pos.append(v[i])
		nor.append(n)
		col.append(c[i])


## The mesh node, then one static body of at most CHUNK boxes per step.
func attach(tile: Dictionary, part: Variant) -> bool:
	if part.mesh == null:
		return true
	if int(part.next) == 0:
		var mi := MeshInstance3D.new()
		mi.name = "Masses_%d_%d" % [tile.key.x, tile.key.y]
		mi.mesh = part.mesh
		mi.material_override = material
		mi.position = tile.origin
		root.add_child(mi)
		part.node = mi
		part.next = 1
		if not (part.shapes as Array).is_empty():
			return false
	else:
		if not _space.is_valid():
			_space = root.get_world_3d().space
		var from := (int(part.next) - 1) * CHUNK
		var to := mini(from + CHUNK, (part.shapes as Array).size())
		var body := PhysicsServer3D.body_create()
		PhysicsServer3D.body_set_mode(body, PhysicsServer3D.BODY_MODE_STATIC)
		for i in range(from, to):
			PhysicsServer3D.body_add_shape(body, (part.shapes[i] as BoxShape3D).get_rid(), part.xforms[i])
		PhysicsServer3D.body_set_state(body, PhysicsServer3D.BODY_STATE_TRANSFORM, Transform3D(Basis.IDENTITY, tile.origin))
		PhysicsServer3D.body_set_space(body, _space)
		(part.bodies as Array).append(body)
		part.next = int(part.next) + 1
		if to < (part.shapes as Array).size():
			return false
	part["on"] = true
	live += 1
	masses += int(part.n)
	triangles += int(part.tris)
	return true


## The mesh node first (it leaves the view at once), then one body per step, then the boxes.
func dispose(_tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		live -= 1
		masses -= int(part.n)
		triangles -= int(part.tris)
	var n: Variant = part.node
	if n != null and is_instance_valid(n):
		if (n as Node).is_inside_tree():
			(n as Node).free()
		else:
			(n as Node).queue_free()
		part.node = null
		if not (part.bodies as Array).is_empty():
			return false
	var bodies: Array = part.bodies
	if not bodies.is_empty():
		var b: RID = bodies.pop_back()
		if b.is_valid():
			PhysicsServer3D.free_rid(b)
		if not bodies.is_empty():
			return false
	part.node = null
	part.mesh = null
	part.shapes = []
	part.xforms = []
	part.next = 0
	return true


func info() -> Dictionary:
	return {"tiles": live, "masses": masses, "triangles": triangles, "bakeHash": bake_hash, "indexTiles": tiles.size()}
