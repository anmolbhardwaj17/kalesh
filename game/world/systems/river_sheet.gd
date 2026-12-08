## The Yamuna outside the pilot (P2-555): one water sheet over the river channel where the frame's ground is drawn
## (game/data/river_sheet.json, made by tools/bake/sources/yamuna.ts, `npm run yamuna`). One mesh, one draw, drawn with
## the tile stand-in "water", which the look turns into the pilot's own water material (materials.json water_still).
## Only for the composite city of the two bakes the file names. `--style-off=river` leaves it out (the cost A/B).
## P2-1038: near the pilot's water the sheet stands at that water's level (one level at the outline), so the file also
## names the frame ground vertices under it to lower (`carve`): `carve_tile` lowers them in a tile's bytes as the
## streaming core reads it (drawn ground and its normals, the rim's skirt wall tops that share them, the colliders), and
## the sheet carries a second surface, the earth bank from its edge down to the ground where the water stands over it.
extends RefCounted

const FILE := "res://data/river_sheet.json"
const NODE := "RiverSheet"


## The parsed file of this city (null until load, or when it is not for this city) and its wet mask.
static var _parsed: Variant = null
static var _wet := PackedByteArray()
static var _wet_box := Vector4i.ZERO  # x0, z0 (m), nx, nz
static var _wet_g := 5.0
## (P2-1038) per tile id: {Vector3i(x, y, z in cm from the tile origin, as baked): new y in cm}
static var _carve := {}
## The tile materials whose vertices the carve lowers (yamuna.ts TERRAIN_MATS, and the rim's skirt wall).
const CARVE_MATS := ["ground", "plot", "lawn", "bed", "moat", "skirt"]


## Reads the file once for the city of these two bakes (before the planting streams: it keeps trees out of the water).
## Returns true when the city has a sheet.
static func read_for(pilot_hash: String, frame_hash: String, off: PackedStringArray) -> bool:
	_parsed = null
	_wet = PackedByteArray()
	_carve = {}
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
	var cv: Dictionary = parsed.get("carve", {})
	for id: String in cv:
		var a: Array = cv[id]
		var m := {}
		for k in range(0, a.size() - 3, 4):
			m[Vector3i(int(a[k]), int(a[k + 1]), int(a[k + 2]))] = int(a[k + 3])
		_carve[id] = m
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


## (P2-1040) Is the plan point in or beside the sheet (its 5 m cell or one of the 8 round it)? The sheet's triangles
## and its water skirt reach up to about a cell past the wet cells, so the planting keeps a tree's foot a cell off.
static func wet_near(x: float, z: float) -> bool:
	if _wet.is_empty():
		return false
	for dj in [-1, 0, 1]:
		for di in [-1, 0, 1]:
			if wet(x + di * _wet_g, z + dj * _wet_g):
				return true
	return false


## Builds the sheet under `parent` from the file `read_for` read. Returns the node or null.
static func attach(parent: Node3D, water: Material, bank: Material = null) -> MeshInstance3D:
	if _parsed == null:
		return null
	var parsed: Dictionary = _parsed
	var mesh := build(parsed)
	if mesh == null:
		return null
	mesh.surface_set_material(0, water)
	if mesh.get_surface_count() > 1 and bank != null:
		mesh.surface_set_material(1, bank)
	var mi := MeshInstance3D.new()
	mi.name = NODE
	mi.mesh = mesh
	var o: Array = parsed.get("origin", [0, 0, 0])
	mi.position = Vector3(float(o[0]), float(o[1]), float(o[2]))
	# a flat sheet a few dm over dry ground: its shadow would only darken the bed it hides
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


## The sheet's mesh from the parsed file (positions relative to its origin), or null when it has no triangles:
## surface 0 the water, surface 1 (when the file has one) the bank.
static func build(parsed: Dictionary) -> ArrayMesh:
	var pos: Array = parsed.get("pos", [])
	var idx: Array = parsed.get("idx", [])
	if idx.size() < 3:
		return null
	var mesh := ArrayMesh.new()
	_add_surface(mesh, pos, idx, true)
	var bank: Dictionary = parsed.get("bank", {})
	if (bank.get("idx", []) as Array).size() >= 3:
		_add_surface(mesh, bank.get("pos", []), bank.get("idx", []), false)
	return mesh


## One surface, flat water normals up, the bank's from its faces. No UV, as the tiles' own water and bed have none
## (P2-1038: the library surface reads a UV.x over 0.5 as a kit piece's frame, and the plan UVs of P2-555 drew the
## sheet a shade off the pilot's water: the straight seam under the Vikas Marg bridge).
static func _add_surface(mesh: ArrayMesh, pos: Array, idx: Array, flat: bool) -> void:
	var verts := PackedVector3Array()
	verts.resize(pos.size() / 3)
	for i in verts.size():
		verts[i] = Vector3(float(pos[i * 3]), float(pos[i * 3 + 1]), float(pos[i * 3 + 2]))
	var index := PackedInt32Array(idx)
	var normals := PackedVector3Array()
	normals.resize(verts.size())
	normals.fill(Vector3.UP)
	if not flat:
		normals.fill(Vector3.ZERO)
		for t in range(0, index.size() - 2, 3):
			var n := (verts[index[t + 2]] - verts[index[t]]).cross(verts[index[t + 1]] - verts[index[t]])
			if n.y < 0.0:
				n = -n
			for q in 3:
				normals[index[t + q]] += n
		for i in normals.size():
			normals[i] = normals[i].normalized() if normals[i].length_squared() > 1e-12 else Vector3.UP
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_INDEX] = index
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)


## Does the carve lower vertices of this tile (its grid key)?
static func carves(key: Vector2i) -> bool:
	return _carve.has("%d_%d" % [key.x, key.y])


## (P2-1038) On a streaming worker, right after the read: lowers the carve's vertices in the tile's bytes, in its
## ground meshes (and their normals round them) and its collider faces, so every system draws and collides with the
## carved ground. Returns the vertices moved. Read only on the static data `read_for` filled.
static func carve_tile(tile: Dictionary) -> int:
	var key: Vector2i = tile.key
	var id := "%d_%d" % [key.x, key.y]
	if not _carve.has(id):
		return 0
	var cv: Dictionary = _carve[id]
	var bytes: PackedByteArray = tile.bytes
	var base := int(tile.base)
	var done := 0
	for m: Dictionary in tile.header.meshes:
		if not str(m.material) in CARVE_MATS:
			continue
		var nv := int(m.vertices)
		var moved := PackedByteArray()
		moved.resize(nv)
		var any := false
		for v in nv:
			var o := base + int(m.pos) + v * 12
			var y_new: Variant = cv.get(_cm(bytes, o))
			if y_new == null:
				continue
			bytes.encode_float(o + 4, float(y_new) / 100.0)
			moved[v] = 1
			any = true
			done += 1
		if any and m.has("nrm") and m.has("idx"):
			_renormal(bytes, base, m, moved)
	for c: Dictionary in tile.header.get("colliders", []):
		for v in int(c.triangles) * 3:
			var o := base + int(c.faces) + v * 12
			var y_new: Variant = cv.get(_cm(bytes, o))
			if y_new != null:
				bytes.encode_float(o + 4, float(y_new) / 100.0)
	tile.bytes = bytes
	return done


## The vertex at byte `o` in cm as the bake keyed it (JavaScript Math.round: floor of v + 0.5).
static func _cm(bytes: PackedByteArray, o: int) -> Vector3i:
	return Vector3i(floori(bytes.decode_float(o) * 100.0 + 0.5), floori(bytes.decode_float(o + 4) * 100.0 + 0.5), floori(bytes.decode_float(o + 8) * 100.0 + 0.5))


## The normals of the vertices that share a face with a moved one, from their faces (area weighted, facing up).
static func _renormal(bytes: PackedByteArray, base: int, m: Dictionary, moved: PackedByteArray) -> void:
	var nv := int(m.vertices)
	var pos := bytes.slice(base + int(m.pos), base + int(m.pos) + nv * 12).to_vector3_array()
	var idx := bytes.slice(base + int(m.idx), base + int(m.idx) + int(m.indices) * 4).to_int32_array()
	var near := PackedByteArray()
	near.resize(nv)
	for t in range(0, idx.size() - 2, 3):
		if moved[idx[t]] == 1 or moved[idx[t + 1]] == 1 or moved[idx[t + 2]] == 1:
			near[idx[t]] = 1
			near[idx[t + 1]] = 1
			near[idx[t + 2]] = 1
	var acc := {}
	for t in range(0, idx.size() - 2, 3):
		var a := idx[t]
		var b := idx[t + 1]
		var c := idx[t + 2]
		if near[a] == 0 and near[b] == 0 and near[c] == 0:
			continue
		var n := (pos[c] - pos[a]).cross(pos[b] - pos[a])
		if n.y < 0.0:
			n = -n
		for v: int in [a, b, c]:
			if near[v] == 1:
				acc[v] = (acc.get(v, Vector3.ZERO) as Vector3) + n
	for v: int in acc:
		var n: Vector3 = acc[v]
		if n.length_squared() < 1e-12:
			continue
		n = n.normalized()
		var o := base + int(m.nrm) + v * 12
		bytes.encode_float(o, n.x)
		bytes.encode_float(o + 4, n.y)
		bytes.encode_float(o + 8, n.z)


## The sheet's numbers for the debug state ({} without one).
static func info(parent: Node) -> Dictionary:
	var mi := parent.get_node_or_null(NODE) as MeshInstance3D
	if mi == null or mi.mesh == null:
		return {}
	return {"triangles": mi.mesh.surface_get_array_index_len(0) / 3, "aabb": [mi.global_position.x + mi.mesh.get_aabb().position.x, mi.global_position.z + mi.mesh.get_aabb().position.z, mi.mesh.get_aabb().size.x, mi.mesh.get_aabb().size.z]}
