## Procedural heavy vehicles (P2-096): the DTC style city bus, the Delhi goods truck and the small loader (a Tata Ace
## kind), built in code to the level of the delivered models, because the owner's bus and truck files were rejected
## (tools/vehicles/models.json reasons). Each answers the same model dictionary as vehicle_models.gd `model(id)`, so the
## vehicle set picks, paints and wears them like any delivered model:
##   {id, meta: {card, kind, dims [w, h, l], paintRef, parody, procedural}, atlas: null, traffic, parked, body: ArrayMesh
##    (body and glass surfaces; a mesh LOD without the small parts from about 60 m), mid, far1: ArrayMesh (one surface,
##    the glass folded in as a dark class), wheels: []}
## Built from the stand-in kit's shapes (scenes/standin/geo.gd Sink) into vehicle_b.gdshader's format: vertex colour
## (sRGB), class and occlusion in UV2 (classes: paint 0 repainted by the set's paint, trim 1, dark 2, metal 3, head lamp 5,
## tail lamp 6, amber 7, plate 8, tyre 10). Faces -Z, origin on the ground at its middle, metres.
## Ids: proc_veh_dtc_bus, proc_veh_truck, proc_veh_loader, and (P2-648) proc_veh_erickshaw, the battery e-rickshaw of
## the traffic (vehicle_proc_erick.gd; interior class 4 for its rexine seats).
extends RefCounted

const Geo := preload("res://scenes/standin/geo.gd")
const Erick := preload("res://vehicles/vehicle_proc_erick.gd")

const IDS := ["proc_veh_dtc_bus", "proc_veh_truck", "proc_veh_loader", "proc_veh_erickshaw"]
## The paint class base colour (a mid grey): the set's paint replaces it one to one (paintRef is its linear luminance).
const BASE := Color("#b5b5b5")
const CLASS := {"paint": 0, "trim": 1, "dark": 2, "metal": 3, "interior": 4, "head": 5, "tail": 6, "amber": 7, "plate": 8, "tyre": 10}
const GLASS := Color("#2a3238")
## Mesh LOD key of the reduced mesh (vehicle_models.gd LOD_KEYS lod2: from about 60 m).
const LOD_KEY := 0.078

static var _cache := {}
static var _mutex := Mutex.new()


## Drops the built models (tests: a cold build on a thread, test_worker_safety.gd).
static func clear() -> void:
	_mutex.lock()
	_cache.clear()
	_mutex.unlock()


static func is_proc(id: String) -> bool:
	return id in IDS


## The model of a procedural id (built once), or {} for an unknown id.
static func model(id: String) -> Dictionary:
	_mutex.lock()
	var hit: Variant = _cache.get(id)
	_mutex.unlock()
	if hit != null:
		return hit
	var big := Geo.Sink.new()
	var small := Geo.Sink.new()
	var meta := {}
	match id:
		"proc_veh_dtc_bus":
			meta = _bus(big, small)
		"proc_veh_truck":
			meta = _truck(big, small)
		"proc_veh_loader":
			meta = _loader(big, small)
		"proc_veh_erickshaw":
			meta = Erick.build(big, small, BASE, GLASS)
		_:
			return {}
	meta.card = id
	meta.procedural = true
	meta.paintRef = BASE.srgb_to_linear().get_luminance()
	var m := _assemble(id, meta, big, small)
	_mutex.lock()
	_cache[id] = m
	_mutex.unlock()
	return m


# ------------------------------------------------------------------ shapes

## A window: the glass box and a near black backing just inside it, so the tinted glass reads dark (an empty cabin)
## instead of showing the painted body under it.
static func _glaze(s: Geo.Sink, c: Vector3, sz: Vector3, rot_y := 0.0) -> void:
	var b := sz - Vector3(0.012, 0.012, 0.012)
	if sz.x <= sz.y and sz.x <= sz.z:
		b.x = sz.x * 0.6
	elif sz.z <= sz.x and sz.z <= sz.y:
		b.z = sz.z * 0.6
	else:
		b.y = sz.y * 0.6
	s.box("dark", Color("#101214"), c, b, rot_y)
	s.box("glass", GLASS, c, sz, rot_y)

## Two wheels on an axle at z (x half track xs), radius r, width w; tyre, rim and hub; dual rear wheels when dual.
static func _axle(big: Geo.Sink, small: Geo.Sink, z: float, xs: float, r: float, w: float, dual := false) -> void:
	var b := Basis(Vector3.BACK, PI * 0.5)
	for sx in [-1.0, 1.0]:
		var c := Vector3(sx * xs, r, z)
		big.put("tyre", Geo.unit_cyl(Geo.SEG_ROUND), Transform3D(b * Basis.from_scale(Vector3(r, w * (1.9 if dual else 1.0), r)), c), Color("#1c1c1c"))
		small.put("metal", Geo.unit_cyl(Geo.SEG_ROUND), Transform3D(b * Basis.from_scale(Vector3(r * 0.56, w * (1.9 if dual else 1.0) + 0.02, r * 0.56)), c), Color("#8d9296"))
		small.put("dark", Geo.unit_cyl(Geo.SEG_SMALL), Transform3D(b * Basis.from_scale(Vector3(r * 0.2, w * (1.9 if dual else 1.0) + 0.04, r * 0.2)), c), Color("#3a3c3e"))


## DTC style low-floor city bus, 12 m: body in the set's paint (green, red or orange), a cream band under the
## windows, a black skirt, the long window band with pillars, a big windscreen, the amber route board, two doors on the
## left (the kerb side), the roof housing of the CNG tanks, mirrors on stalks.
static func _bus(big: Geo.Sink, small: Geo.Sink) -> Dictionary:
	var W := 2.55
	var L := 12.0
	var H := 3.18
	var side := Geo.side()
	var hl := L * 0.5
	big.ext("paint", BASE, Geo.rounded_rect(-hl, 0.32, hl, H - 0.3, 0.22), W, Transform3D(side, Vector3(W * 0.5, 0, 0)))
	# roof: a little narrower and rounded, a light grey (sun reflecting paint on Delhi buses)
	big.ext("trim", Color("#d9d8d2"), Geo.rounded_rect(-hl + 0.05, H - 0.42, hl - 0.05, H, 0.18), W - 0.12, Transform3D(side, Vector3((W - 0.12) * 0.5, 0, 0)))
	# CNG tank housing on the roof
	big.box("trim", Color("#c9c8c2"), Vector3(0, H + 0.2, 0.8), Vector3(W - 0.5, 0.42, 4.6))
	small.box("dark", Color("#6d6f70"), Vector3(0, H + 0.42, 0.8), Vector3(W - 0.7, 0.04, 4.4))
	# skirt and the cream band
	big.box("dark", Color("#232425"), Vector3(0, 0.44, 0), Vector3(W + 0.02, 0.24, L - 0.12))
	big.box("trim", Color("#efe6c8"), Vector3(0, 1.36, 0.2), Vector3(W + 0.03, 0.16, L - 0.9))
	# window band both sides (glass), pillars in dark trim
	for sx in [-1.0, 1.0]:
		_glaze(big, Vector3(sx * (W * 0.5 + 0.005), 2.05, 0.55), Vector3(0.02, 1.05, L - 2.0))
		var z := -hl + 1.5
		while z < hl - 0.4:
			small.box("dark", Color("#2b2d2f"), Vector3(sx * (W * 0.5 + 0.018), 2.05, z), Vector3(0.02, 1.07, 0.12))
			z += 1.32
	# doors on the left (-X, the kerb side): front and middle, glass top and a dark frame
	for dz in [-hl + 1.05, 0.9]:
		big.box("dark", Color("#2a2b2c"), Vector3(-W * 0.5 - 0.012, 1.42, dz), Vector3(0.02, 2.2, 1.15))
		_glaze(big, Vector3(-W * 0.5 - 0.024, 1.62, dz), Vector3(0.02, 1.6, 1.0))
		small.box("amber", Color("#f0b429"), Vector3(-W * 0.5 - 0.03, 2.62, dz), Vector3(0.02, 0.06, 0.9))
	# front: windscreen, route board, lamps, bumper, plate
	_glaze(big, Vector3(0, 1.98, -hl - 0.005), Vector3(W - 0.18, 1.36, 0.02))
	small.box("dark", Color("#151617"), Vector3(0, 2.86, -hl - 0.01), Vector3(W - 0.3, 0.3, 0.03))
	small.box("amber", Color("#ffb020"), Vector3(0.1, 2.86, -hl - 0.02), Vector3(1.7, 0.18, 0.02))
	small.box("trim", Color("#efe6c8"), Vector3(0, 1.2, -hl - 0.01), Vector3(W - 0.1, 0.12, 0.03))
	for sx in [-1.0, 1.0]:
		small.box("head", Color("#fff4dc"), Vector3(sx * 0.95, 0.78, -hl - 0.02), Vector3(0.34, 0.16, 0.04))
		small.box("amber", Color("#f2a33a"), Vector3(sx * 1.12, 0.98, -hl - 0.02), Vector3(0.12, 0.1, 0.04))
		# mirror on a stalk, hanging forward of the screen
		small.rod("dark", Color("#1f2021"), Vector3(sx * (W * 0.5 - 0.05), 2.5, -hl + 0.1), Vector3(sx * (W * 0.5 + 0.18), 2.6, -hl - 0.35), 0.025)
		small.box("dark", Color("#1f2021"), Vector3(sx * (W * 0.5 + 0.2), 2.35, -hl - 0.38), Vector3(0.08, 0.38, 0.2))
	big.box("dark", Color("#222324"), Vector3(0, 0.46, -hl - 0.04), Vector3(W - 0.04, 0.3, 0.1))
	small.box("plate", Color("#f2f0ea"), Vector3(0, 0.62, -hl - 0.1), Vector3(0.5, 0.13, 0.02))
	# rear: small window, tail lamps, bumper, engine grille
	_glaze(big, Vector3(0, 2.28, hl + 0.005), Vector3(W - 0.7, 0.8, 0.02))
	small.box("dark", Color("#2b2d2f"), Vector3(0, 1.0, hl + 0.01), Vector3(1.4, 0.55, 0.02))
	for sx in [-1.0, 1.0]:
		small.box("tail", Color("#c81e1e"), Vector3(sx * 1.08, 0.95, hl + 0.02), Vector3(0.18, 0.5, 0.04))
	big.box("dark", Color("#222324"), Vector3(0, 0.46, hl + 0.04), Vector3(W - 0.04, 0.3, 0.1))
	small.box("plate", Color("#f2f0ea"), Vector3(0, 0.66, hl + 0.1), Vector3(0.5, 0.13, 0.02))
	# wheel arches (dark) and the wheels
	for z in [-hl + 2.55, hl - 3.25]:
		for sx in [-1.0, 1.0]:
			big.box("dark", Color("#18191a"), Vector3(sx * (W * 0.5 + 0.004), 0.62, z), Vector3(0.02, 0.62, 1.22))
		_axle(big, small, z, W * 0.5 - 0.2, 0.5, 0.3)
	return {"kind": "bus", "dims": [W + 0.4, H + 0.42, L], "parody": {"make": "Rajdhani", "model": "Nagar 12"}}


## Delhi goods truck, 7.6 m: a rounded cab in the set's paint with a painted visor, a black bumper and grille, the
## wooden cargo body with high boards in hand-painted bands, dual rear wheels.
static func _truck(big: Geo.Sink, small: Geo.Sink) -> Dictionary:
	var W := 2.34
	var L := 7.6
	var hl := L * 0.5
	var side := Geo.side()
	var z0 := -hl
	var z1 := -hl + 1.9
	# chassis rails under everything
	big.box("dark", Color("#1e1f20"), Vector3(0, 0.78, 0.2), Vector3(1.0, 0.24, L - 0.6))
	# cab: profile with a raked windscreen
	var cab := PackedVector2Array([Vector2(z0 + 0.02, 0.62), Vector2(z0, 1.45), Vector2(z0 + 0.18, 2.55), Vector2(z0 + 0.3, 2.78),
		Vector2(z1, 2.78), Vector2(z1, 0.62)])
	big.ext("paint", BASE, cab, W, Transform3D(side, Vector3(W * 0.5, 0, 0)))
	_glaze(big, Vector3(0, 2.05, z0 + 0.09), Vector3(W - 0.28, 0.82, 0.03), 0.0)
	for sx in [-1.0, 1.0]:
		_glaze(big, Vector3(sx * (W * 0.5 + 0.005), 2.1, z0 + 0.95), Vector3(0.02, 0.7, 0.85))
		small.rod("dark", Color("#1f2021"), Vector3(sx * (W * 0.5), 2.3, z0 + 0.4), Vector3(sx * (W * 0.5 + 0.28), 2.3, z0 + 0.25), 0.02)
		small.box("dark", Color("#1f2021"), Vector3(sx * (W * 0.5 + 0.3), 2.1, z0 + 0.25), Vector3(0.06, 0.4, 0.18))
		small.box("head", Color("#fff4dc"), Vector3(sx * 0.85, 1.0, z0 - 0.02), Vector3(0.26, 0.2, 0.04))
		small.box("amber", Color("#f2a33a"), Vector3(sx * 1.05, 1.0, z0 - 0.02), Vector3(0.1, 0.12, 0.04))
	# painted visor over the screen (red with a yellow edge) and the grille
	small.box("trim", Color("#b8262b"), Vector3(0, 2.66, z0 + 0.12), Vector3(W + 0.06, 0.2, 0.3))
	small.box("trim", Color("#f0c02a"), Vector3(0, 2.55, z0 + 0.0), Vector3(W + 0.06, 0.04, 0.06))
	small.box("metal", Color("#9aa0a4"), Vector3(0, 1.1, z0 - 0.015), Vector3(1.0, 0.42, 0.03))
	big.box("dark", Color("#1e1f20"), Vector3(0, 0.62, z0 - 0.06), Vector3(W + 0.04, 0.26, 0.14))
	small.box("plate", Color("#e9c22c"), Vector3(0, 0.62, z0 - 0.14), Vector3(0.5, 0.13, 0.02))
	# cargo body: floor, boards in bands (wood brown, a yellow and a green band, the tailgate in red)
	var bz0 := z1 + 0.1
	var bz1 := hl
	var blen := bz1 - bz0
	var bc := (bz0 + bz1) * 0.5
	big.box("trim", Color("#5a3a24"), Vector3(0, 1.05, bc), Vector3(W, 0.18, blen))
	for sx in [-1.0, 1.0]:
		big.box("trim", Color("#7a4a2a"), Vector3(sx * (W * 0.5 - 0.04), 1.85, bc), Vector3(0.08, 1.45, blen))
		small.box("trim", Color("#e8b923"), Vector3(sx * (W * 0.5 + 0.002), 1.42, bc), Vector3(0.02, 0.16, blen - 0.1))
		small.box("trim", Color("#2e7d4f"), Vector3(sx * (W * 0.5 + 0.002), 2.32, bc), Vector3(0.02, 0.16, blen - 0.1))
		for k in 5:
			small.box("dark", Color("#3b2618"), Vector3(sx * (W * 0.5 + 0.004), 1.85, bz0 + 0.1 + k * (blen - 0.2) / 4.0), Vector3(0.02, 1.45, 0.07))
	big.box("trim", Color("#7a4a2a"), Vector3(0, 1.85, bz0 + 0.04), Vector3(W, 1.45, 0.08))
	big.box("trim", Color("#a8322c"), Vector3(0, 1.85, bz1 - 0.04), Vector3(W, 1.45, 0.08))
	small.box("trim", Color("#e8b923"), Vector3(0, 2.3, bz1 + 0.002), Vector3(W - 0.2, 0.22, 0.02))
	small.box("trim", Color("#1f5fa8"), Vector3(0, 1.55, bz1 + 0.002), Vector3(W - 0.5, 0.3, 0.02))
	for sx in [-1.0, 1.0]:
		small.box("tail", Color("#c81e1e"), Vector3(sx * 0.95, 0.85, bz1 + 0.03), Vector3(0.2, 0.14, 0.04))
	small.box("plate", Color("#e9c22c"), Vector3(0, 0.82, bz1 + 0.03), Vector3(0.5, 0.13, 0.02))
	big.box("dark", Color("#1e1f20"), Vector3(0, 0.64, bz1 - 0.05), Vector3(W - 0.2, 0.12, 0.1))
	# mudguards and wheels
	for z in [z0 + 1.0, hl - 1.65]:
		for sx in [-1.0, 1.0]:
			small.box("dark", Color("#18191a"), Vector3(sx * (W * 0.5 - 0.25), 1.12, z), Vector3(0.5, 0.04, 1.2))
	_axle(big, small, z0 + 1.0, W * 0.5 - 0.28, 0.48, 0.28)
	_axle(big, small, hl - 1.65, W * 0.5 - 0.36, 0.48, 0.28, true)
	return {"kind": "truck", "dims": [W + 0.6, 2.8, L], "parody": {"make": "Bhim", "model": "Haulmaster 1109"}}


## Small loader, 3.8 m (the Tata Ace kind): a short cab in the set's paint, a big windscreen, an open bed with steel
## drop sides, small wheels.
static func _loader(big: Geo.Sink, small: Geo.Sink) -> Dictionary:
	var W := 1.52
	var L := 3.8
	var hl := L * 0.5
	var side := Geo.side()
	var z0 := -hl
	var z1 := -hl + 1.25
	big.box("dark", Color("#1e1f20"), Vector3(0, 0.46, 0.15), Vector3(0.8, 0.14, L - 0.5))
	var cab := PackedVector2Array([Vector2(z0 + 0.02, 0.36), Vector2(z0, 0.95), Vector2(z0 + 0.32, 1.78), Vector2(z0 + 0.42, 1.86),
		Vector2(z1, 1.86), Vector2(z1, 0.36)])
	big.ext("paint", BASE, cab, W, Transform3D(side, Vector3(W * 0.5, 0, 0)))
	var screen := PackedVector2Array([Vector2(z0 - 0.012, 1.0), Vector2(z0 + 0.3, 1.72), Vector2(z0 + 0.36, 1.72), Vector2(z0 + 0.05, 1.0)])
	var back := PackedVector2Array()
	for q in screen:
		back.append(q + Vector2(0.012, 0.0))
	big.ext("dark", Color("#101214"), back, W - 0.16, Transform3D(side, Vector3((W - 0.16) * 0.5, 0, 0)))
	big.ext("glass", GLASS, screen, W - 0.14, Transform3D(side, Vector3((W - 0.14) * 0.5, 0, 0)))
	for sx in [-1.0, 1.0]:
		_glaze(big, Vector3(sx * (W * 0.5 + 0.005), 1.4, z0 + 0.82), Vector3(0.02, 0.5, 0.6))
		small.box("head", Color("#fff4dc"), Vector3(sx * 0.55, 0.78, z0 - 0.02), Vector3(0.2, 0.12, 0.04))
		small.box("amber", Color("#f2a33a"), Vector3(sx * 0.67, 0.92, z0 - 0.02), Vector3(0.08, 0.08, 0.04))
		small.rod("dark", Color("#1f2021"), Vector3(sx * (W * 0.5), 1.42, z0 + 0.4), Vector3(sx * (W * 0.5 + 0.16), 1.45, z0 + 0.3), 0.015)
		small.box("dark", Color("#1f2021"), Vector3(sx * (W * 0.5 + 0.17), 1.38, z0 + 0.3), Vector3(0.04, 0.2, 0.12))
	small.box("dark", Color("#2a2b2c"), Vector3(0, 0.62, z0 - 0.015), Vector3(0.7, 0.18, 0.03))
	big.box("dark", Color("#1e1f20"), Vector3(0, 0.42, z0 - 0.04), Vector3(W, 0.16, 0.1))
	small.box("plate", Color("#e9c22c"), Vector3(0, 0.42, z0 - 0.1), Vector3(0.4, 0.11, 0.02))
	# bed and drop sides (painted steel, grey blue)
	var bz0 := z1 + 0.04
	var blen := hl - bz0
	var bc := (bz0 + hl) * 0.5
	big.box("trim", Color("#4a4d50"), Vector3(0, 0.72, bc), Vector3(W, 0.08, blen))
	for sx in [-1.0, 1.0]:
		big.box("trim", Color("#6f8ea8"), Vector3(sx * (W * 0.5 - 0.02), 0.98, bc), Vector3(0.04, 0.44, blen))
		small.box("dark", Color("#3a4652"), Vector3(sx * (W * 0.5 + 0.002), 0.98, bc), Vector3(0.02, 0.05, blen - 0.06))
	big.box("trim", Color("#6f8ea8"), Vector3(0, 0.98, hl - 0.02), Vector3(W, 0.44, 0.04))
	big.box("trim", Color("#6f8ea8"), Vector3(0, 1.1, bz0 + 0.02), Vector3(W, 0.68, 0.04))
	for sx in [-1.0, 1.0]:
		small.box("tail", Color("#c81e1e"), Vector3(sx * 0.6, 0.62, hl + 0.01), Vector3(0.12, 0.12, 0.04))
	small.box("plate", Color("#e9c22c"), Vector3(0, 0.6, hl + 0.01), Vector3(0.4, 0.11, 0.02))
	_axle(big, small, z0 + 0.62, W * 0.5 - 0.12, 0.29, 0.17)
	_axle(big, small, hl - 0.75, W * 0.5 - 0.12, 0.29, 0.17)
	return {"kind": "loader", "dims": [W + 0.4, 1.86, L], "parody": {"make": "Chhotu", "model": "Loader 1T"}}


# ------------------------------------------------------------------ meshes

## Body and glass arrays from the two sinks (big first: the reduced LOD keeps only its triangles), the model dict.
static func _assemble(id: String, meta: Dictionary, big: Geo.Sink, small: Geo.Sink) -> Dictionary:
	var body := _empty()
	var glass := _empty()
	var big_body_idx := 0
	var big_glass_idx := 0
	for pass_i in 2:
		var s: Geo.Sink = big if pass_i == 0 else small
		for k: String in s.batches:
			var b = s.batches[k]
			if k == "glass":
				_append(glass, b, -1)
			else:
				_append(body, b, int(CLASS.get(k, 2)))
		if pass_i == 0:
			big_body_idx = (body[Mesh.ARRAY_INDEX] as PackedInt32Array).size()
			big_glass_idx = (glass[Mesh.ARRAY_INDEX] as PackedInt32Array).size()
	# a mesh LOD must hold fewer indices than its base (the engine refuses one that does not)
	var bi: PackedInt32Array = body[Mesh.ARRAY_INDEX]
	var gi: PackedInt32Array = glass[Mesh.ARRAY_INDEX]
	# one surface versions (glass as dark body) for the parked bands
	var one := _empty()
	_concat(one, body, -1)
	_concat(one, glass, 2)
	var src := {"body": body, "glass": glass, "one": one,
		"body_lod": {LOD_KEY: bi.slice(0, big_body_idx)} if big_body_idx < bi.size() else {},
		"glass_lod": {LOD_KEY: gi.slice(0, big_glass_idx)} if big_glass_idx >= 3 and big_glass_idx < gi.size() else {}}
	var m := {"id": id, "meta": meta, "atlas": null, "wheels": [], "src": src}
	var mesh := copy(m, "traffic")
	var single := copy(m, "mid")
	m.merge({"traffic": mesh, "parked": mesh, "body": mesh, "mid": single, "far1": single})
	return m


## A fresh mesh of a procedural model from the arrays it keeps (P2-653): "traffic" (body and glass, the reduced LOD) or
## "mid" (one surface). The parked bands take these instead of ArrayMesh.duplicate(), which reads the surfaces back from
## the renderer and so waits on the main thread when the boot warms the parked models on a thread of its own.
static func copy(m: Dictionary, which: String) -> ArrayMesh:
	var src: Dictionary = m.src
	var mesh := ArrayMesh.new()
	if which == "mid":
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, src.one)
		mesh.surface_set_name(0, "veh_body")
		return mesh
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, src.body, [], src.body_lod)
	mesh.surface_set_name(0, "veh_body")
	if (src.glass[Mesh.ARRAY_INDEX] as PackedInt32Array).size() > 0:
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, src.glass, [], src.glass_lod)
		mesh.surface_set_name(1, "veh_glass")
	return mesh


static func _empty() -> Array:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array()
	a[Mesh.ARRAY_NORMAL] = PackedVector3Array()
	a[Mesh.ARRAY_COLOR] = PackedColorArray()
	a[Mesh.ARRAY_TEX_UV] = PackedVector2Array()
	a[Mesh.ARRAY_TEX_UV2] = PackedVector2Array()
	a[Mesh.ARRAY_INDEX] = PackedInt32Array()
	return a


## Appends a sink batch: colour as is (sRGB, like the build's COLOR_0), UV2 = (class, occlusion); occlusion from the
## height (darker low down and under the body), so the shader's crease grime and the occlusion term have something.
static func _append(out: Array, b, cls: int) -> void:
	var v: PackedVector3Array = out[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = out[Mesh.ARRAY_NORMAL]
	var c: PackedColorArray = out[Mesh.ARRAY_COLOR]
	var uv: PackedVector2Array = out[Mesh.ARRAY_TEX_UV]
	var uv2: PackedVector2Array = out[Mesh.ARRAY_TEX_UV2]
	var idx: PackedInt32Array = out[Mesh.ARRAY_INDEX]
	for k in Mesh.ARRAY_MAX:
		out[k] = null
	var base := v.size()
	var bv: PackedVector3Array = b.verts
	var bn: PackedVector3Array = b.norms
	var bc: PackedColorArray = b.cols
	v.append_array(bv)
	n.append_array(bn)
	c.append_array(bc)
	for i in bv.size():
		uv.append(Vector2.ZERO)
		var ao := clampf(0.55 + bv[i].y * 0.28, 0.55, 1.0)
		if bn[i].y < -0.5:
			ao = 0.35
		uv2.append(Vector2(float(maxi(cls, 0)), ao))
	for k: int in b.idx:
		idx.append(base + k)
	out[Mesh.ARRAY_VERTEX] = v
	out[Mesh.ARRAY_NORMAL] = n
	out[Mesh.ARRAY_COLOR] = c
	out[Mesh.ARRAY_TEX_UV] = uv
	out[Mesh.ARRAY_TEX_UV2] = uv2
	out[Mesh.ARRAY_INDEX] = idx


## Appends whole arrays; cls >= 0 recolours them as that class (the glass folded into the body).
static func _concat(out: Array, src: Array, cls: int) -> void:
	var base := (out[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
	var v: PackedVector3Array = out[Mesh.ARRAY_VERTEX]
	v.append_array(src[Mesh.ARRAY_VERTEX])
	out[Mesh.ARRAY_VERTEX] = v
	var n: PackedVector3Array = out[Mesh.ARRAY_NORMAL]
	n.append_array(src[Mesh.ARRAY_NORMAL])
	out[Mesh.ARRAY_NORMAL] = n
	var c: PackedColorArray = out[Mesh.ARRAY_COLOR]
	var uv: PackedVector2Array = out[Mesh.ARRAY_TEX_UV]
	var uv2: PackedVector2Array = out[Mesh.ARRAY_TEX_UV2]
	var sc: PackedColorArray = src[Mesh.ARRAY_COLOR]
	var s2: PackedVector2Array = src[Mesh.ARRAY_TEX_UV2]
	uv.append_array(src[Mesh.ARRAY_TEX_UV])
	for i in sc.size():
		c.append(GLASS if cls >= 0 else sc[i])
		uv2.append(Vector2(float(cls), s2[i].y) if cls >= 0 else s2[i])
	out[Mesh.ARRAY_COLOR] = c
	out[Mesh.ARRAY_TEX_UV] = uv
	out[Mesh.ARRAY_TEX_UV2] = uv2
	var idx: PackedInt32Array = out[Mesh.ARRAY_INDEX]
	for k: int in (src[Mesh.ARRAY_INDEX] as PackedInt32Array):
		idx.append(base + k)
	out[Mesh.ARRAY_INDEX] = idx
