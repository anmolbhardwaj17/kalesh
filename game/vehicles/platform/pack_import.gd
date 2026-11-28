## The imported body pack reader (P2-335, harness/design/VEHICLE_PLATFORM.md section 6 "Source B"): a pack the body
## intake wrote (node tools/vehicles/build.mjs --body <id>) at public/assets/vehicles/packs/<id>.glb, read into the
## same Dictionary a code pack builds (body_pack.gd), so assembly, levels, damage and mods treat both alike.
## The .glb is read straight from its bytes (each triangle turned from glTF's winding to Godot's) (no GLTFDocument import: CUSTOM0 rides in the custom attribute _CUSTOM0,
## which the importer does not keep): nodes part_<id>_l<k> (a missing one is an empty level), far, and the visual
## wheels wheel_<side>_l<k> and caliper_<side>_l<k> (owner 2026-11-25: the file's own wheels are drawn, the physics
## wheel stays the platform's); the pack data in the scene extras `kalesh_pack`. Vectors in the data (pivot, axis,
## pos, dir, at) become Vector3, colours Color. The two hulls are made here from the parts' player level (under and
## over the belt), as test_saloon.gd does. Cached per id. No class_name: loaded by path.
extends RefCounted

const AssetImages := preload("res://core/asset_images.gd")
const Plate := preload("res://vehicles/platform/body/parts/plate.gd")
const Sheet := preload("res://vehicles/platform/body/parts/plate_sheet.gd")
const ImportCabin := preload("res://vehicles/platform/import_cabin.gd")

const DIR := "public/assets/vehicles/packs/"
const VEC_KEYS := ["pivot", "axis", "pos", "dir", "at", "centre"]
const EMPTY_KEYS := ["verts", "norms", "cols", "uv2s", "custom", "idx"]

static var _cache := {}


static func path_of(id: String) -> String:
	return AssetImages.repo_root().path_join(DIR + id + ".glb")


static func exists(id: String) -> bool:
	return id != "" and id.is_valid_filename() and FileAccess.file_exists(path_of(id))


static func clear() -> void:
	_cache.clear()


## The pack of an id ({} with an error printed when the file is missing or unreadable).
static func load_pack(id: String) -> Dictionary:
	if _cache.has(id):
		return _cache[id]
	var path := path_of(id)
	var g := read_glb(path)
	if g.is_empty():
		push_error("import pack %s: cannot read %s" % [id, path])
		return {}
	var json: Dictionary = g.json
	var scenes: Array = json.get("scenes", [])
	var data: Variant = (scenes[int(json.get("scene", 0))] as Dictionary).get("extras", {}).get("kalesh_pack") if scenes.size() > 0 else null
	if not (data is Dictionary):
		push_error("import pack %s: no kalesh_pack in the scene extras" % id)
		return {}
	var by_name := {}
	var nodes: Array = json.get("nodes", [])
	for n: Dictionary in nodes:
		if n.has("mesh"):
			by_name[str(n.get("name", ""))] = int(n.mesh)
	var pack: Dictionary = _vectors(data)
	var parts: Dictionary = pack.parts
	for pid: String in pack.order:
		var p: Dictionary = parts[pid]
		p.idx = int(p.idx)
		var levels := []
		for k in 4:
			var nm := "part_%s_l%d" % [pid, k]
			levels.append(level(json, g.bin, int(by_name[nm])) if by_name.has(nm) else empty_level())
		p.levels = levels
	_marks(pack)
	# a file with no interior gets the code cabin, sized to its body (P2-667, import_cabin.gd)
	if not bool(pack.get("raw", false)):
		pack["cabin"] = "code" if not ImportCabin.add(pack).is_empty() else "file"
	pack.far = level(json, g.bin, int(by_name.far)) if by_name.has("far") else empty_level()
	var wheels := {}
	for side: String in ["r", "l"]:
		if not by_name.has("wheel_%s_l0" % side):
			continue
		var w: Dictionary = (pack.get("wheels", {}) as Dictionary).get(side, {})
		var lv := []
		var cal := []
		for k in 4:
			var wn := "wheel_%s_l%d" % [side, k]
			var cn := "caliper_%s_l%d" % [side, k]
			if by_name.has(wn):
				lv.append(level(json, g.bin, int(by_name[wn])))
			if by_name.has(cn):
				cal.append(level(json, g.bin, int(by_name[cn])))
		w["levels"] = lv
		w["caliper"] = cal
		wheels[side] = w
	pack.wheels = wheels
	pack.hulls = hulls(pack)
	_cache[id] = pack
	return pack


## The parody marks of the pack (P2-344 round 2: the file's real badges are erased and these sit where they were):
## data `marks` [{id, cell (word | mark | plate), kind (plate for a number plate, P2-341; else a badge), on (the part it
## sits on), centre, dir, size [w, h], thick}] in pack space,
## measured on the part's face by the intake. Each is a cut-out badge slab from parts/plate.gd on the plate sheet, its
## own part mounted in the part under it; the pack then carries the sheet as its atlas.
static func _marks(pack: Dictionary) -> void:
	var marks: Variant = pack.get("marks")
	if not (marks is Array) or (marks as Array).is_empty():
		return
	var order: Array = pack.order
	for mk: Dictionary in marks:
		var id := str(mk.id)
		var idx := order.size() + 1
		# a plate (P2-341: cell plate, kind plate) is the sheet's number plate, a badge a cut-out word or mark
		var r := Plate.build({"idx": idx, "centre": mk.centre, "dir": mk.dir, "size": mk.size, "thick": float(mk.get("thick", 0.002)),
			"kind": str(mk.get("kind", "badge")), "cell": str(mk.get("cell", "mark")), "bend": true})
		# it dents with the part it sits on (P2-336 round 2: a plate that stood still on a bumper pushed in 10 cm floated)
		var w := _dent_weight(pack, str(mk.on))
		# a mark only the cockpit sees (`l0_only`, P2-654: the hub cover) is on the player level alone
		if bool(mk.get("l0_only", false)):
			for lv in range(1, 4):
				r.levels[lv] = empty_level()
		for l: Dictionary in r.levels:
			var cu: PackedByteArray = l.custom
			for i in range(1, cu.size(), 4):
				cu[i] = w
			l.custom = cu
		# a number plate is held by two screws and hangs by one, then falls (the part table, VEHICLE_PLATFORM.md section
		# 7; P2-337); a badge stays with its part
		var plate := str(mk.get("kind", "badge")) == "plate"
		pack.parts[id] = {"idx": idx, "glass": false, "levels": r.levels, "mount": {"kind": "screws" if plate else "in", "parent": str(mk.on)}, "hull": "",
			"damage": {"dent_m": float(w) / 255.0 * 0.12, "breaks": "hang_fall" if plate else "none", "hold_n": 200.0 if plate else 9000.0,
				"mass_kg": 0.5 if plate else 0.05}, "budget": 200}
		order.append(id)
	pack.atlas = Sheet.texture()


## The dent weight byte (CUSTOM0.g) of a part: its level 0's largest (0 for an unknown part).
static func _dent_weight(pack: Dictionary, id: String) -> int:
	if not (pack.parts as Dictionary).has(id):
		return 0
	var cu: PackedByteArray = pack.parts[id].levels[0].custom
	var w := 0
	for i in range(1, cu.size(), 4):
		w = maxi(w, cu[i])
	return w


## An empty level in the pack's level format.
static func empty_level() -> Dictionary:
	return {"verts": PackedVector3Array(), "norms": PackedVector3Array(), "cols": PackedColorArray(), "uv2s": PackedVector2Array(),
		"custom": PackedByteArray(), "idx": PackedInt32Array()}


## {json, bin} of a .glb file, or {}.
static func read_glb(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var b := FileAccess.get_file_as_bytes(path)
	if b.size() < 20 or b.decode_u32(0) != 0x46546C67:
		return {}
	var jlen := b.decode_u32(12)
	var json: Variant = JSON.parse_string(b.slice(20, 20 + jlen).get_string_from_utf8())
	if not (json is Dictionary):
		return {}
	var off := 20 + jlen
	var bin := PackedByteArray()
	if off + 8 <= b.size():
		var blen := b.decode_u32(off)
		bin = b.slice(off + 8, off + 8 + blen)
	return {"json": json, "bin": bin}


## The raw bytes of an accessor (tightly packed: the intake writes no stride).
static func _bytes(json: Dictionary, bin: PackedByteArray, ai: int) -> PackedByteArray:
	var acc: Dictionary = json.accessors[ai]
	var bv: Dictionary = json.bufferViews[int(acc.bufferView)]
	var start := int(bv.get("byteOffset", 0)) + int(acc.get("byteOffset", 0))
	var comp := {5126: 4, 5125: 4, 5123: 2, 5122: 2, 5121: 1, 5120: 1}[int(acc.componentType)] as int
	var width := {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[str(acc.type)] as int
	return bin.slice(start, start + int(acc.count) * comp * width)


## One mesh (its first primitive) in the pack's level format.
static func level(json: Dictionary, bin: PackedByteArray, mi: int) -> Dictionary:
	var prim: Dictionary = (json.meshes[mi].primitives as Array)[0]
	var at: Dictionary = prim.attributes
	var p := _bytes(json, bin, int(at.POSITION)).to_float32_array()
	# a raw pack writes its normal as four signed bytes and its class and occlusion as bytes (P2-344)
	var raw := at.has("_NORMAL8")
	var n := PackedFloat32Array() if raw else _bytes(json, bin, int(at.NORMAL)).to_float32_array()
	var n8 := _bytes(json, bin, int(at._NORMAL8)) if raw else PackedByteArray()
	var ca := _bytes(json, bin, int(at._CLSAO)) if raw else PackedByteArray()
	# colours as floats, or as normalised bytes (a raw pack, P2-344)
	var cacc: Dictionary = json.accessors[int(at.COLOR_0)]
	var cb := _bytes(json, bin, int(at.COLOR_0))
	var bytes_col := int(cacc.componentType) != 5126
	var c := PackedFloat32Array() if bytes_col else cb.to_float32_array()
	var u := PackedFloat32Array() if raw else _bytes(json, bin, int(at.TEXCOORD_1)).to_float32_array()
	var out := empty_level()
	var nv := p.size() / 3
	var verts := PackedVector3Array()
	var norms := PackedVector3Array()
	var cols := PackedColorArray()
	var uv2s := PackedVector2Array()
	verts.resize(nv)
	norms.resize(nv)
	cols.resize(nv)
	uv2s.resize(nv)
	for i in nv:
		verts[i] = Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
		if raw:
			norms[i] = Vector3(n8.decode_s8(i * 4), n8.decode_s8(i * 4 + 1), n8.decode_s8(i * 4 + 2)).normalized()
			uv2s[i] = Vector2(ca[i * 4], ca[i * 4 + 1] / 255.0)
		else:
			norms[i] = Vector3(n[i * 3], n[i * 3 + 1], n[i * 3 + 2])
			uv2s[i] = Vector2(u[i * 2], u[i * 2 + 1])
		cols[i] = Color8(cb[i * 4], cb[i * 4 + 1], cb[i * 4 + 2], cb[i * 4 + 3]) if bytes_col else Color(c[i * 4], c[i * 4 + 1], c[i * 4 + 2], c[i * 4 + 3])
	out.verts = verts
	out.norms = norms
	out.cols = cols
	out.uv2s = uv2s
	out.custom = _bytes(json, bin, int(at._CUSTOM0))
	# glTF winds a front face counter-clockwise, Godot clockwise (as the code packs and rig_geo wind theirs): turn each
	# triangle round, as Godot's own glTF importer does
	var ix := _bytes(json, bin, int(prim.indices)).to_int32_array()
	for t in ix.size() / 3:
		var b := ix[t * 3 + 1]
		ix[t * 3 + 1] = ix[t * 3 + 2]
		ix[t * 3 + 2] = b
	out.idx = ix
	return out


## The data with its vectors and colours typed (recursively).
static func _vectors(v: Variant, key := "") -> Variant:
	if v is Dictionary:
		var out := {}
		for k: String in v:
			out[k] = _vectors(v[k], k)
		return out
	if v is Array:
		var a: Array = v
		if key in VEC_KEYS and a.size() == 3 and a.all(func(x: Variant) -> bool: return x is float or x is int):
			return Vector3(float(a[0]), float(a[1]), float(a[2]))
		if key == "colour" and a.size() >= 3:
			return Color(float(a[0]), float(a[1]), float(a[2]))
		return a.map(func(x: Variant) -> Variant: return _vectors(x))
	return v


## The two convex hulls: the parts' player level under and over the belt (parts with an empty hull left out).
static func hulls(pack: Dictionary) -> Array:
	var belt := float(pack.get("belt_y", 1.0))
	var lower := PackedVector3Array()
	var upper := PackedVector3Array()
	for pid: String in pack.order:
		var p: Dictionary = pack.parts[pid]
		if str(p.get("hull", "")) == "":
			continue
		var vs: PackedVector3Array = (p.levels[0] as Dictionary).verts
		# a raw pack has about a million points: every n-th is plenty for a convex hull of the whole body
		var step := maxi(1, vs.size() / 4000)
		for vi in range(0, vs.size(), step):
			var q := vs[vi]
			if q.y <= belt + 0.03:
				lower.append(q)
			if q.y >= belt - 0.03:
				upper.append(q)
	return [_reduce(lower), _reduce(upper)]


static func _reduce(pts: PackedVector3Array) -> PackedVector3Array:
	if pts.size() < 4:
		return pts
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = pts
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_POINTS, arrays)
	var sh := m.create_convex_shape(true, false)
	return sh.points if sh != null and sh.points.size() >= 4 else pts


## One mesh of a wheel or caliper level, its material set (the rig's), or null when empty.
static func wheel_mesh(lv: Dictionary, mat: Material, name: String) -> ArrayMesh:
	var BodyPack: GDScript = load("res://vehicles/platform/body_pack.gd")
	var m: ArrayMesh = BodyPack.call("mesh", {"parts": {"w": {"levels": [lv]}}}, ["w"], 0, mat, Vector3.ZERO, name)
	return m
