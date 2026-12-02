## Versions of a body pack (P2-330, harness/design/VEHICLE_PLATFORM.md section 9): from a platform car (a build sheet
## whose body names a pack, fitted on its chassis) the same dictionary a delivered model answers in
## game/vehicles/vehicle_models.gd `model(id)`, so the vehicle set can pick, paint and wear it like any model:
##   {id, meta {card, kind, dims [w, h, l], wheels [{pos, r, width}], paintRef, platform, pack, procedural, parody},
##    atlas (null), traffic (level 0 with the wheels merged in, mesh LODs lod1, lod2, far at vehicle_models LOD_KEYS),
##    parked (level 1 base, LODs lod2 and far), body (level 0 without wheels, for a driven vehicle), wheels [{mesh, pos,
##    r, width}], bands {close, near, mid, far} (the parked MultiMesh meshes, materials set: mid and far one surface,
##    the glass folded in as the dark class: one draw call a band past 35 m)}; meta also carries levelTris (each level's
##    triangles, wheels in), levelIndices and vertexBuffers (the counts the tests read).
## Levels: the pack's part levels 1, 2 and 3 (built again, never cut down: packs/<id>.gd) and its far proxy, each with
## the chassis's wheels built at a matching side count. Every level of a surface (body, glass) sits in one vertex
## buffer, each level an index array into it, each with fewer indices than the one before. Frame: the model's own,
## x right, y up from the ground at ride, z back, its origin on the ground under the body's middle.
## Since P2-345 vehicle_models.gd `model(id)` answers a platform car id with this dictionary (on by default,
## --platform-cars=off keeps it out) and game/data/vehicles/vehicle_set.json picks the Bichhoo (suv_bichhoo) for traffic
## and parking; vehicle_models `material`, `painted` and `glass_of` hand a platform model to the functions here. The
## car bay draws it too (game/scenes/carbay/carbay_row.gd). Materials: vehicle_p (the platform paint, per instance on the parked bands) and
## vehicle_p_glass. Cached per car id. No class_name: loaded by path.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const Geo := preload("res://vehicles/platform/pack_geo.gd")
const VehicleModels := preload("res://vehicles/vehicle_models.gd")
const Baked := preload("res://world/baked/baked_libs.gd")
const BODY_SHADER := preload("res://vehicles/shaders/vehicle_p.gdshader")
const GLASS_SHADER := preload("res://vehicles/shaders/vehicle_p_glass.gdshader")

const LOD_KEYS := VehicleModels.LOD_KEYS
## The baked store's library of the staged platform cars and the root its code key follows (P2-345).
const BAKE_LIB := "platform_cars"
const BAKE_ROOT := "res://vehicles/platform/pack_models.gd"
const BODY_DIR := "res://data/vehicles/platform/bodies/"
## Glass folded into the body on the mid and far bands (vehicle_models GLASS_FAR, class 2).
const GLASS_FAR := Color(0.2, 0.24, 0.27)
## The pack level of each traffic level (0, 1, 2); the far proxy is the pack's `far`.
const PACK_LEVEL := [1, 2, 3]
## Wheel sides per traffic level and the far proxy.
const WHEEL_SEG := [14, 10, 8, 6]
const TYRE := Color(0.16, 0.16, 0.17)
const RIM := Color(0.6, 0.61, 0.63)
## Triangle budgets (section 9): level 0, 1, 2 and the far proxy, wheels in. Level 0 (under 27 m) 15,000 since
## 2026-11-26 (owner: "ok lets try this"; fine detail from normal maps), was 8,000.
const BUDGET := [15000, 3000, 900, 250]

static var _cache := {}
static var _mats := {}
## (P2-769) head_floor per model id, and the share it gives (vehicle_p head_floor).
static var _floors := {}
const HEAD_FLOOR := 0.4
static var _glass: ShaderMaterial = null


## The model of a platform car id (cached), or {} when it does not fit or has no pack.
static func model(car_id: String) -> Dictionary:
	if _cache.has(car_id):
		return _cache[car_id]
	var r := PlatformCars.build(car_id)
	if not r.ok or not (r.tune as Resource).has_meta("body_pack"):
		return {}
	var t: Resource = r.tune
	var rep: Dictionary = t.get_meta("platform_fit")
	var ctx := {"frontAxleZ": float(rep.hardpoints.frontAxleZ), "tyreR": float(rep.ride.tyreRadiusM),
		"archUpF": float(rep.arch.front.centreUpM), "archUpR": float(rep.arch.rear.centreUpM)}
	var tr := float(rep.ride.tyreRadiusM)
	var tw := float(rep.ride.tyreWidthM)
	var pack_id := str(t.get_meta("body_pack"))
	# (P2-345) the staged arrays from the baked store when its key matches: the imported pack's read (its parts' levels,
	# the badges, the hulls: about 250 ms for the Bichhoo) runs only when the file, the sheets or the code changed
	var key := Baked.key_of(Baked.code_key([BAKE_ROOT]), {"car": car_id, "ctx": ctx, "tr": tr, "tw": tw, "files": _file_marks(car_id, pack_id)})
	var staged: Variant = Baked.cached(BAKE_LIB, car_id, key, func() -> Variant:
		var pk := BodyPack.load_id(pack_id, ctx)
		if pk.is_empty() or not pk.has("far"):
			return {}
		return stage(car_id, pk, tr, tw))
	if not (staged is Dictionary) or (staged as Dictionary).is_empty():
		return {}
	var m := assemble(staged)
	_cache[car_id] = m
	return m


## What the staged data of a car follows besides the code: its build sheet's and body sheet's bytes and its imported
## pack's size and change time (an 18 MB file: no md5 at boot).
static func _file_marks(car_id: String, pack_id: String) -> Array:
	var out := []
	for p: String in [PlatformCars.DIR + car_id + ".json", BODY_DIR + pack_id + ".json"]:
		out.append(FileAccess.get_md5(p) if FileAccess.file_exists(p) else "")
	var PackImport: GDScript = load("res://vehicles/platform/pack_import.gd")
	var glb: String = PackImport.call("path_of", pack_id)
	if FileAccess.file_exists(glb):
		var f := FileAccess.open(glb, FileAccess.READ)
		out.append([f.get_length() if f != null else 0, FileAccess.get_modified_time(glb)])
	return out


static func clear() -> void:
	_cache.clear()
	_mats.clear()
	_floors.clear()


## The dictionary of a pack (pack space: the origin under the front axle) with wheels of radius tr and width tw at the
## pack's wheelbase and tracks.
static func build(id: String, pk: Dictionary, tr: float, tw: float) -> Dictionary:
	return assemble(stage(id, pk, tr, tw))


## The plain data of a pack's versions (P2-345: what the baked store keeps, so a boot skips the pack's read): the body
## and glass vertex buffers, each level's index array, the body without wheels, the four wheels' arrays and the meta.
static func stage(id: String, pk: Dictionary, tr: float, tw: float) -> Dictionary:
	var n: Dictionary = pk.needs
	var sp := BodyPack.split(pk)
	# the body's box in pack space, and the shift to the model frame (origin under the body's middle)
	var box := AABB()
	var first := true
	for pid: String in pk.order:
		var ab := BodyPack.part_aabb(pk.parts[pid])
		box = ab if first else box.merge(ab)
		first = false
	var shift := Vector3(0.0, 0.0, -box.get_center().z)
	var wb := float(n.wheelbase_m)
	var wheels := [Vector3(-float(n.track_front_m) * 0.5, tr, 0.0), Vector3(float(n.track_front_m) * 0.5, tr, 0.0),
		Vector3(-float(n.track_rear_m) * 0.5, tr, wb), Vector3(float(n.track_rear_m) * 0.5, tr, wb)]
	var body := _Buf.new()
	var glass := _Buf.new()
	var body_idx := []
	var glass_idx := []
	var body_only := PackedInt32Array()
	var tris := []
	for lv in 4:
		var start := body.idx.size()
		var parts_b: Array = [pk.far] if lv == 3 else sp.body.map(func(p: String) -> Dictionary: return _level(pk, p, PACK_LEVEL[lv]))
		for a: Dictionary in parts_b:
			body.add(a, shift)
		if lv == 0:
			body_only = body.idx.slice(start)
		for w: Vector3 in wheels:
			body.add(_wheel_arrays(pk, tr, tw, lv, w.x < 0.0), shift + w)
		body_idx.append(body.idx.slice(start))
		var gs := glass.idx.size()
		if lv < 3:
			for p: String in sp.glass:
				glass.add(_level(pk, p, PACK_LEVEL[lv]), shift)
		glass_idx.append(glass.idx.slice(gs) if glass.idx.size() > gs else PackedInt32Array([0, 0, 0]))
		tris.append((body.idx.size() - start) / 3 + (glass.idx.size() - gs) / 3)
	var meta := {"card": id, "kind": "car", "procedural": true, "platform": true, "pack": str(pk.id),
		"dims": [snappedf(box.size.x, 0.001), snappedf(box.end.y, 0.001), snappedf(box.size.z, 0.001)],
		"wheels": wheels.map(func(w: Vector3) -> Dictionary: return {"pos": [w.x, w.y, w.z + shift.z], "r": tr, "width": tw}),
		"paintRef": float(pk.get("paint_ref", 0.4)), "lampMask": bool(pk.get("lamp_mask", false)), "parody": {"make": "Platform", "model": str(pk.id)}, "levelTris": tris,
		"levelIndices": {"body": body_idx.map(func(x: PackedInt32Array) -> int: return x.size()), "glass": glass_idx.map(func(x: PackedInt32Array) -> int: return x.size())},
		"vertexBuffers": {"body": body.v.size(), "glass": glass.v.size()}}
	var ws := []
	for w: Vector3 in wheels:
		ws.append({"arrays": _wheel_arrays(pk, tr, tw, 0, w.x < 0.0), "pos": Vector3(w.x, w.y, w.z + shift.z), "r": tr, "width": tw})
	return {"id": id, "meta": meta, "body": body.data(), "glass": glass.data(), "bodyIdx": body_idx, "glassIdx": glass_idx,
		"bodyOnly": body_only, "wheels": ws}


## The model dictionary of staged data: the meshes made from its arrays (fresh, so it runs on any thread).
static func assemble(d: Dictionary) -> Dictionary:
	var body := _Buf.from(d.body)
	var glass := _Buf.from(d.glass)
	var body_idx: Array[PackedInt32Array] = []
	var glass_idx: Array[PackedInt32Array] = []
	for x: PackedInt32Array in d.bodyIdx:
		body_idx.append(x)
	for x: PackedInt32Array in d.glassIdx:
		glass_idx.append(x)
	var traffic := _mesh(body, glass, body_idx, glass_idx, 0)
	var parked := _mesh(body, glass, body_idx, glass_idx, 1)
	var bo: Array[PackedInt32Array] = [d.bodyOnly]
	var go: Array[PackedInt32Array] = [glass_idx[0]]
	var drive := _mesh(body, glass, bo, go, 0)
	var out := {"id": str(d.id), "meta": d.meta, "atlas": null, "traffic": traffic, "parked": parked, "body": drive, "wheels": []}
	for w: Dictionary in d.wheels:
		var wm := ArrayMesh.new()
		wm.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, _arrays_of(w.arrays), [], {}, Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
		wm.surface_set_name(0, "veh_body")
		(out.wheels as Array).append({"mesh": wm, "pos": w.pos, "r": w.r, "width": w.width})
	out["bands"] = _bands(out, body, glass, body_idx, glass_idx)
	return out


## A part's arrays at a pack level (its last level when it has fewer).
static func _level(pk: Dictionary, id: String, lv: int) -> Dictionary:
	var levels: Array = pk.parts[id].levels
	return levels[mini(lv, levels.size() - 1)]


## A wheel's arrays at a traffic level (0 to 3): an imported pack's own wheel (P2-335: its levels 1, 2, 3 and 3 again
## for the far proxy, already turned for its side), else the lathe wheel below.
static func _wheel_arrays(pk: Dictionary, tr: float, tw: float, lv: int, left: bool) -> Dictionary:
	var ws: Dictionary = pk.get("wheels", {})
	var side := "l" if left else "r"
	if ws.has(side) and not (ws[side].levels as Array).is_empty():
		var levels: Array = ws[side].levels
		return levels[mini(lv + 1, levels.size() - 1)]
	return _wheel(tr, tw, lv, left).arrays()


## A wheel at a traffic level (3: the far proxy's), outboard face out (the left one turned half round, never
## mirrored): the tyre turned on a lathe, the rim's face.
static func _wheel(tr: float, tw: float, lv: int, left: bool) -> Geo:
	var g := Geo.new()
	g.set_part(0, 0.0, 0)
	g.xf = Transform3D(Basis(Vector3.UP, PI) if left else Basis.IDENTITY, Vector3.ZERO)
	var hw := tw * 0.5
	var rim := tr * 0.62
	var seg: int = WHEEL_SEG[lv]
	g.set_paint(TYRE, Geo.CLS_TYRE, 0.9)
	var prof: Array
	match lv:
		0:
			prof = [Vector2(-hw, rim), Vector2(-hw, tr * 0.9), Vector2(-hw * 0.8, tr), Vector2(hw * 0.8, tr), Vector2(hw, tr * 0.9), Vector2(hw, rim)]
		1:
			prof = [Vector2(-hw, rim), Vector2(-hw, tr), Vector2(hw, tr), Vector2(hw, rim)]
		_:
			prof = [Vector2(-hw, tr), Vector2(hw, tr), Vector2(hw, rim)]
	g.lathe(prof, seg, Vector3.ZERO, 35.0)
	g.set_paint(RIM, Geo.CLS_RIM, 1.0)
	g.disc(Vector3(hw * 0.7 if lv < 2 else hw, 0.0, 0.0), 0.0, rim, seg, 1.0)
	return g


## A growing vertex buffer of one surface (pack level arrays appended, moved by an offset).
class _Buf:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var u2 := PackedVector2Array()
	var cu := PackedByteArray()
	var idx := PackedInt32Array()

	func add(a: Dictionary, off: Vector3, recolour := false) -> void:
		var base := v.size()
		for p: Vector3 in a.verts:
			v.append(p + off)
		n.append_array(a.norms)
		if recolour:
			for i in (a.verts as PackedVector3Array).size():
				c.append(GLASS_FAR)
				u2.append(Vector2(2.0, (a.uv2s as PackedVector2Array)[i].y))
		else:
			c.append_array(a.cols)
			u2.append_array(a.uv2s)
		cu.append_array(a.custom)
		for i: int in a.idx:
			idx.append(base + i)

	func data() -> Dictionary:
		return {"v": v, "n": n, "c": c, "u2": u2, "cu": cu}

	static func from(d: Dictionary) -> _Buf:
		var b := _Buf.new()
		b.v = d.v
		b.n = d.n
		b.c = d.c
		b.u2 = d.u2
		b.cu = d.cu
		return b

	func arrays() -> Array:
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = v
		arr[Mesh.ARRAY_NORMAL] = n
		arr[Mesh.ARRAY_COLOR] = c
		arr[Mesh.ARRAY_TEX_UV2] = u2
		arr[Mesh.ARRAY_CUSTOM0] = cu
		return arr


static func _arrays_of(a: Dictionary) -> Array:
	var b := _Buf.new()
	b.add(a, Vector3.ZERO)
	var arr := b.arrays()
	arr[Mesh.ARRAY_INDEX] = b.idx
	return arr


## A two surface mesh (veh_body, veh_glass) over the whole buffers: base level `from`, the levels after it as LODs.
static func _mesh(body: _Buf, glass: _Buf, bi: Array[PackedInt32Array], gi: Array[PackedInt32Array], from: int) -> ArrayMesh:
	var keys := [LOD_KEYS.lod1, LOD_KEYS.lod2, LOD_KEYS.far]
	var out := ArrayMesh.new()
	var fmt := Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
	var s := 0
	for pair: Array in [[body, bi, "veh_body"], [glass, gi, "veh_glass"]]:
		var buf: _Buf = pair[0]
		var levels: Array[PackedInt32Array] = pair[1]
		if buf.v.is_empty():
			continue
		var arr := buf.arrays()
		arr[Mesh.ARRAY_INDEX] = levels[from]
		var lods := {}
		for k in range(from + 1, levels.size()):
			# the LOD key of level k (1: lod1 ...): a parked mesh's base is level 1, its LODs lod2 and far
			lods[keys[k - 1]] = levels[k]
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], lods, fmt)
		out.surface_set_name(s, pair[2])
		s += 1
	return out


## The parked bands (vehicle_models parked_bands): close the traffic mesh, near the parked mesh, mid level 2 and far
## the proxy, each of those two in one surface with the glass folded in; per instance paint and wear.
static func _bands(m: Dictionary, body: _Buf, glass: _Buf, bi: Array[PackedInt32Array], gi: Array[PackedInt32Array]) -> Dictionary:
	var pm := parked_material(m)
	# fresh meshes from the buffers, never duplicate(): that reads back from the renderer and waits for the main thread,
	# and the boot warms the parked models on a thread of its own (P2-345, boot_preload.gd, P2-653)
	var close := _mesh(body, glass, bi, gi, 0)
	var near := _mesh(body, glass, bi, gi, 1)
	for x: ArrayMesh in [close, near]:
		for s in x.get_surface_count():
			x.surface_set_material(s, glass_material() if x.surface_get_name(s) == "veh_glass" else pm)
	var mid := _single(body, glass, bi[2], gi[2])
	var far := _single(body, glass, bi[3], PackedInt32Array())
	mid.surface_set_material(0, pm)
	far.surface_set_material(0, pm)
	return {"close": close, "near": near, "mid": mid, "far": far}


## One surface of one level: the body's triangles and the glass's, the glass recoloured as the dark class.
static func _single(body: _Buf, glass: _Buf, bidx: PackedInt32Array, gidx: PackedInt32Array) -> ArrayMesh:
	var out := _Buf.new()
	for pair: Array in [[body, bidx, false], [glass, gidx, true]]:
		var b: _Buf = pair[0]
		var ix: PackedInt32Array = pair[1]
		if ix.size() < 3 or (ix.size() == 3 and ix[0] == ix[1]):
			continue
		# only the vertices the level uses, renumbered
		var map := {}
		var sub := {"verts": PackedVector3Array(), "norms": PackedVector3Array(), "cols": PackedColorArray(), "uv2s": PackedVector2Array(), "custom": PackedByteArray(), "idx": PackedInt32Array()}
		for i: int in ix:
			if not map.has(i):
				map[i] = (sub.verts as PackedVector3Array).size()
				sub.verts.append(b.v[i])
				sub.norms.append(b.n[i])
				sub.cols.append(b.c[i])
				sub.uv2s.append(b.u2[i])
				sub.custom.append_array(b.cu.slice(i * 4, i * 4 + 4))
			sub.idx.append(map[i])
		out.add(sub, Vector3.ZERO, bool(pair[2]))
	var arr := out.arrays()
	arr[Mesh.ARRAY_INDEX] = out.idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	mesh.surface_set_name(0, "veh_body")
	return mesh


## The body material for a paint (alpha 0: the model's own colours) and a wear 0..1, cached.
static func material(m: Dictionary, paint: Color, wear: float) -> ShaderMaterial:
	var key := "%s|%s|%.2f" % [m.id, paint.to_html(), wear]
	if _mats.has(key):
		return _mats[key]
	var mat := ShaderMaterial.new()
	mat.shader = BODY_SHADER
	mat.resource_name = "veh_body"
	mat.set_shader_parameter("paint", paint)
	mat.set_shader_parameter("paint_ref", float(m.meta.paintRef))
	mat.set_shader_parameter("wear", wear)
	# an imported file's lamps glow on their light pieces only (P2-341, vehicle_p lamp_mask)
	mat.set_shader_parameter("lamp_mask", bool(m.meta.get("lampMask", false)))
	mat.set_shader_parameter("head_floor", head_floor(m))
	_mats[key] = mat
	return mat


## (P2-769) The head lamp light share of a file with no head lamp light piece: HEAD_FLOOR when the lamp mask is on and
## none of its low beam pieces (class 5 or 7, role 1) is bright enough to glow by vehicle_p's lamp_lit (the Desire's head
## lamps are one flat grey, #515151), else 0. Read once a model from its traffic mesh's body surface.
static func head_floor(m: Dictionary) -> float:
	if not bool(m.meta.get("lampMask", false)) or not (m.get("traffic") is ArrayMesh):
		return 0.0
	if _floors.has(m.id):
		return _floors[m.id]
	var mesh: ArrayMesh = m.traffic
	var head := 0
	var lit := 0
	for s in mesh.get_surface_count():
		if mesh.surface_get_name(s) != "veh_body":
			continue
		var arr := mesh.surface_get_arrays(s)
		var cu: Variant = arr[Mesh.ARRAY_CUSTOM0]
		var uv2: Variant = arr[Mesh.ARRAY_TEX_UV2]
		var col: Variant = arr[Mesh.ARRAY_COLOR]
		if not (cu is PackedByteArray) or uv2 == null or col == null:
			continue
		for v in (uv2 as PackedVector2Array).size():
			# a low beam piece: class 5, or class 7 (vehicle_p lights a role 1 amber class piece as a head lamp too)
			var cls := int(round(fposmod((uv2 as PackedVector2Array)[v].x, 16.0)))
			if (cls != 5 and cls != 7) or int((cu as PackedByteArray)[v * 4 + 3]) != 1:
				continue
			head += 1
			var c: Color = (col as PackedColorArray)[v].srgb_to_linear()
			if smoothstep(0.06, 0.5, maxf(c.r, maxf(c.g, c.b))) > 0.5:
				lit += 1
	_floors[m.id] = HEAD_FLOOR if head > 0 and lit == 0 else 0.0
	return _floors[m.id]


## The parked MultiMesh material: paint and wear per instance from INSTANCE_CUSTOM (rgb paint, a = 1 + wear).
static func parked_material(m: Dictionary) -> ShaderMaterial:
	var key := "%s|parked" % m.id
	if _mats.has(key):
		return _mats[key]
	var mat := ShaderMaterial.new()
	mat.shader = BODY_SHADER
	mat.resource_name = "veh_body"
	mat.set_shader_parameter("per_instance", true)
	mat.set_shader_parameter("paint_ref", float(m.meta.paintRef))
	mat.set_shader_parameter("lamp_mask", bool(m.meta.get("lampMask", false)))
	_mats[key] = mat
	return mat


static func glass_material() -> ShaderMaterial:
	if _glass == null:
		_glass = ShaderMaterial.new()
		_glass.shader = GLASS_SHADER
		_glass.resource_name = "veh_glass"
	return _glass


## A mesh of the model (traffic, parked or body) with its materials set for a paint and wear.
static func painted(m: Dictionary, which: String, paint: Color, wear: float) -> ArrayMesh:
	var key := "%s|%s|%s|%.2f|mesh" % [m.id, which, paint.to_html(), wear]
	if _mats.has(key):
		return _mats[key]
	var mesh := (m[which] as ArrayMesh).duplicate() as ArrayMesh
	for s in mesh.get_surface_count():
		mesh.surface_set_material(s, glass_material() if mesh.surface_get_name(s) == "veh_glass" else material(m, paint, wear))
	_mats[key] = mesh
	return mesh
