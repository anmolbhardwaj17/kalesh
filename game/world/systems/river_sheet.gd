## The Yamuna outside the pilot (P2-555): one water sheet over the river channel where the frame's ground is drawn
## (game/data/river_sheet.json, made by tools/bake/sources/yamuna.ts, `npm run yamuna`). One mesh, one draw, drawn with
## the tile stand-in "water", which the look turns into the pilot's own water material (materials.json water_still).
## Only for the composite city of the two bakes the file names; the ground colliders stay as they are.
## `--style-off=river` leaves it out (the cost A/B).
extends RefCounted

const FILE := "res://data/river_sheet.json"
const NODE := "RiverSheet"


## The parsed file of this city (null until load, or when it is not for this city) and its wet mask.
static var _parsed: Variant = null
static var _wet := PackedByteArray()
static var _wet_box := Vector4i.ZERO  # x0, z0 (m), nx, nz
static var _wet_g := 5.0


## Reads the file once for the city of these two bakes (before the planting streams: it keeps trees out of the water).
## Returns true when the city has a sheet.
static func read_for(pilot_hash: String, frame_hash: String, off: PackedStringArray) -> bool:
	_parsed = null
	_wet = PackedByteArray()
	if "river" in off or frame_hash == "" or not FileAccess.file_exists(FILE):
		return false
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(FILE))
	if typeof(parsed) != TYPE_DICTIONARY:
		push_warning("river sheet: %s does not parse" % FILE)
		return false
	var key: Dictionary = parsed.get("key", {})
	if str(key.get("pilot", "")) != pilot_hash or str(key.get("frame", "")) != frame_hash:
		push_warning("river sheet: made for pilot %s and frame %s, the city is %s and %s (npm run yamuna); not drawn" % [key.get("pilot", ""), key.get("frame", ""), pilot_hash, frame_hash])
		return false
	_parsed = parsed
	var w: Dictionary = parsed.get("wet", {})
	var nx := int(w.get("nx", 0))
	var nz := int(w.get("nz", 0))
	if nx > 0 and nz > 0:
		_wet_box = Vector4i(int(w.get("x0", 0)), int(w.get("z0", 0)), nx, nz)
		_wet_g = float(w.get("g", 5.0))
		_wet.resize(nx * nz)
		var runs: Array = w.get("runs", [])
		for k in range(0, runs.size() - 2, 3):
			var row := int(runs[k]) * nx
			for i in range(int(runs[k + 1]), int(runs[k + 2]) + 1):
				_wet[row + i] = 1
	return true


## Is the plan point under the sheet (5 m cells)? Read only after load: safe on the streaming workers.
static func wet(x: float, z: float) -> bool:
	if _wet.is_empty():
		return false
	var i := int(floorf((x - _wet_box.x) / _wet_g))
	var j := int(floorf((z - _wet_box.y) / _wet_g))
	return i >= 0 and j >= 0 and i < _wet_box.z and j < _wet_box.w and _wet[j * _wet_box.z + i] == 1


## Builds the sheet under `parent` from the file `read_for` read. Returns the node or null.
static func attach(parent: Node3D, water: Material) -> MeshInstance3D:
	if _parsed == null:
		return null
	var parsed: Dictionary = _parsed
	var mesh := build(parsed)
	if mesh == null:
		return null
	mesh.surface_set_material(0, water)
	var mi := MeshInstance3D.new()
	mi.name = NODE
	mi.mesh = mesh
	var o: Array = parsed.get("origin", [0, 0, 0])
	mi.position = Vector3(float(o[0]), float(o[1]), float(o[2]))
	# a flat sheet a few dm over dry ground: its shadow would only darken the bed it hides
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


## The sheet's mesh from the parsed file (positions relative to its origin), or null when it has no triangles.
static func build(parsed: Dictionary) -> ArrayMesh:
	var pos: Array = parsed.get("pos", [])
	var idx: Array = parsed.get("idx", [])
	if idx.size() < 3:
		return null
	var verts := PackedVector3Array()
	verts.resize(pos.size() / 3)
	for i in verts.size():
		verts[i] = Vector3(float(pos[i * 3]), float(pos[i * 3 + 1]), float(pos[i * 3 + 2]))
	var normals := PackedVector3Array()
	normals.resize(verts.size())
	normals.fill(Vector3.UP)
	# world plan UVs (1 unit = 1 m), as the tiles give their flat faces
	var o: Array = parsed.get("origin", [0, 0, 0])
	var uvs := PackedVector2Array()
	uvs.resize(verts.size())
	for i in verts.size():
		uvs[i] = Vector2(verts[i].x + float(o[0]), verts[i].z + float(o[2]))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_TEX_UV] = uvs
	arrays[Mesh.ARRAY_INDEX] = PackedInt32Array(idx)
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


## The sheet's numbers for the debug state ({} without one).
static func info(parent: Node) -> Dictionary:
	var mi := parent.get_node_or_null(NODE) as MeshInstance3D
	if mi == null or mi.mesh == null:
		return {}
	return {"triangles": mi.mesh.surface_get_array_index_len(0) / 3, "aabb": [mi.global_position.x + mi.mesh.get_aabb().position.x, mi.global_position.z + mi.mesh.get_aabb().position.z, mi.mesh.get_aabb().size.x, mi.mesh.get_aabb().size.z]}
