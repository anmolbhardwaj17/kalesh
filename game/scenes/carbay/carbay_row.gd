## The car bay's test row (P2-330, harness/design/VEHICLE_PLATFORM.md section 9): the versions of a platform car
## (game/vehicles/platform/pack_models.gd) along the test strip north of the pad, drawn the way the street draws them.
## Traffic bodies are MeshInstance3D nodes of the traffic mesh (its mesh LODs at the vehicle_models LOD_KEYS, two draw
## calls each); parked ones are MultiMesh bands by distance from the bay_row camera (close, near, mid, far: the
## numbers of game/world/systems/plot_dress.gd, with its shadow-only bands of the next lower level), paint and wear
## per instance. Five paints and three wear levels run through the rows (the nearest cars already show all three: the first pair
## heavy, the next clean, the next half).
## - build(car, parked, traffic, copies): makes the row (copies: that many more rows on the same spots, the GPU cost
##   probe's amplifier); show(on): shows or hides all of it (the cost A/B).
## - view(name): bay_row (along the row from its south end), bay_row_near (the first parked cars close), bay_lod_side_<d>
##   (the LOD subject from its left rear quarter at d metres, P2-334), bay_lod_<d> (one traffic body at d metres on the strip,
##   the chase camera's 70 degree field of view). The LOD subject stands alone at SUBJECT_Z, the row hidden.
## - draw_calls(viewport): the row's draw calls by kind (traffic bodies, each band), measured as a frame A/B.
## Coordinates: east +X, north -Z, metres; the cars face north. No class_name: loaded by path.
extends Node3D

const PackModels := preload("res://vehicles/platform/pack_models.gd")

## plot_dress.gd's band edges (P2-096), copied (the car lane never loads the golden street files).
const CLOSE_BAND_M := 12.0
const NEAR_BAND_M := 35.0
const MID_BAND_M := 90.0
const BAND_MESH := ["close", "near", "mid", "far"]
## The shadow-only band of each band (the next lower level; the far band casts none).
const SHADOW_MESH := ["near", "mid", "far", ""]
const PAINTS := [Color("#e9e7e1"), Color("#a9adb2"), Color("#a3201c"), Color("#1f3f7a"), Color("#17181a")]
const WEARS := [0.0, 0.5, 1.0]
const ROW_START_Z := -24.0
const PARKED_X := 6.2
const PARKED_GAP := 5.3
const LANE_X := 2.1
const TRAFFIC_GAP := 11.0
## The bay_row camera (south end of the row, eye height of a person, looking up the strip).
const ROW_EYE := Vector3(-0.8, 1.65, -16.0)
const ROW_AT := Vector3(0.0, 0.9, -60.0)
## bay_row_near: the first parked cars of the west line from the strip, close (their paint and dust).
const NEAR_EYE := Vector3(-2.2, 1.55, -19.0)
const NEAR_AT := Vector3(-6.2, 0.75, -31.0)
const SUBJECT_Z := -260.0
const CHASE_FOV := 70.0

var model: Dictionary = {}
var traffic_nodes: Array[MeshInstance3D] = []
var band_nodes: Array[MultiMeshInstance3D] = []
var band_counts := [0, 0, 0, 0]
var subject: MeshInstance3D


## The row: `parked` cars in two lines along the strip's edges, `traffic` bodies in its two lanes.
func build(car: String, parked: int, traffic: int, copies := 0) -> Dictionary:
	for c in get_children():
		remove_child(c)
		c.free()
	traffic_nodes.clear()
	band_nodes.clear()
	model = PackModels.model(car)
	if model.is_empty():
		return {"error": "car %s has no body pack versions" % car}
	var rows := []
	for i in parked:
		var side := -1.0 if i % 2 == 0 else 1.0
		rows.append(Transform3D(Basis.IDENTITY, Vector3(side * PARKED_X, 0.0, ROW_START_Z - float(i / 2) * PARKED_GAP)))
	# the bands by distance from the bay_row eye
	var per_band := [[], [], [], []]
	for i in rows.size():
		var d := (rows[i] as Transform3D).origin.distance_to(ROW_EYE)
		var b := 0 if d < CLOSE_BAND_M else (1 if d < NEAR_BAND_M else (2 if d < MID_BAND_M else 3))
		(per_band[b] as Array).append(i)
	var bands: Dictionary = model.bands
	for cp in copies + 1:
		_parked_bands(rows, per_band, bands, cp)
		_traffic(traffic, cp)
	subject = MeshInstance3D.new()
	subject.name = "LodSubject"
	subject.mesh = PackModels.painted(model, "traffic", PAINTS[2], 0.3)
	subject.transform = Transform3D(Basis(Vector3.UP, deg_to_rad(-35.0)), Vector3(0.0, 0.0, SUBJECT_Z))
	subject.visible = false
	add_child(subject)
	return {"car": car, "parked": parked, "traffic": traffic, "copies": copies, "bands": {"close": band_counts[0], "near": band_counts[1], "mid": band_counts[2], "far": band_counts[3]},
		"levelTris": model.meta.levelTris, "levelIndices": model.meta.levelIndices, "vertexBuffers": model.meta.vertexBuffers}


## One copy of the parked bands (copy 0 is the row; more copies stand on the same spots, the cost probe's
## amplifier: the cost of one row is the A/B over the copies).
func _parked_bands(rows: Array, per_band: Array, bands: Dictionary, cp: int) -> void:
	for b in 4:
		band_counts[b] = (per_band[b] as Array).size()
		for shadow in 2:
			var mesh_key: String = BAND_MESH[b] if shadow == 0 else SHADOW_MESH[b]
			if mesh_key == "" or (per_band[b] as Array).is_empty():
				continue
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_custom_data = true
			mm.mesh = bands[mesh_key]
			mm.instance_count = (per_band[b] as Array).size()
			for k in mm.instance_count:
				var i: int = per_band[b][k]
				mm.set_instance_transform(k, rows[i])
				# paint in linear (INSTANCE_CUSTOM is not converted as a source_color uniform is), wear in alpha
				var p: Color = (PAINTS[i % PAINTS.size()] as Color).srgb_to_linear()
				mm.set_instance_custom_data(k, Color(p.r, p.g, p.b, 1.0 + float(WEARS[(i / 2 + 2) % WEARS.size()])))
			var mi := MultiMeshInstance3D.new()
			mi.name = "Parked_%s%s_%d" % [BAND_MESH[b], "_shadow" if shadow == 1 else "", cp]
			mi.multimesh = mm
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY if shadow == 1 else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			mi.set_meta("band", b)
			mi.set_meta("shadow", shadow == 1)
			add_child(mi)
			band_nodes.append(mi)


## One copy of the traffic bodies.
func _traffic(traffic: int, cp: int) -> void:
	for i in traffic:
		var lane := -1.0 if i % 2 == 0 else 1.0
		var mi := MeshInstance3D.new()
		mi.name = "Traffic_%d_%d" % [i, cp]
		mi.mesh = PackModels.painted(model, "traffic", PAINTS[(i + 2) % PAINTS.size()], float(WEARS[(i + 1) % WEARS.size()]))
		# northbound on the left lane (India drives on the left), southbound on the right
		var h := 0.0 if lane < 0.0 else PI
		mi.transform = Transform3D(Basis(Vector3.UP, h), Vector3(lane * LANE_X, 0.0, ROW_START_Z - 6.0 - float(i / 2) * TRAFFIC_GAP))
		add_child(mi)
		traffic_nodes.append(mi)


## Shows or hides the row, or only its traffic or parked part (the LOD subject stays as it is). kind "band:<name>"
## (close, near, mid, far) shows that parked band alone, colour and shadow; "band:<name>:colour" or ":shadow" one of
## the two (the cost breakdown of P2-455).
func show_row(on: bool, kind := "all") -> void:
	for n in traffic_nodes:
		n.visible = on and (kind == "all" or kind == "traffic")
	var parts := kind.split(":")
	for n in band_nodes:
		var vis := on and kind != "traffic"
		if parts[0] == "band":
			vis = on and parts.size() > 1 and BAND_MESH[int(n.get_meta("band"))] == parts[1]
			if vis and parts.size() > 2:
				vis = bool(n.get_meta("shadow")) == (parts[2] == "shadow")
		n.visible = vis


## Poses `cam` for bay_row or bay_lod_<d>; answers the pose or {error}.
func view(name: String, cam: Camera3D) -> Dictionary:
	if model.is_empty():
		return {"error": "no row: car('row') first"}
	if name == "bay_row" or name == "bay_row_near":
		subject.visible = false
		show_row(true)
		var eye := ROW_EYE if name == "bay_row" else NEAR_EYE
		# the game's chase camera field of view (bay_row is where the row's cost is measured)
		cam.fov = CHASE_FOV if name == "bay_row" else 50.0
		cam.global_position = eye
		cam.look_at(ROW_AT if name == "bay_row" else NEAR_AT, Vector3.UP)
		cam.current = true
		return {"view": name, "eye": [eye.x, eye.y, eye.z]}
	if name.begins_with("bay_lod_side_"):
		# P2-334: the subject from its left rear quarter at d metres, a standing person's eye height (the traffic
		# level's interior through its side glass)
		var ds := float(name.trim_prefix("bay_lod_side_"))
		if not (ds > 0.0):
			return {"error": "bay_lod_side_<metres>, not %s" % name}
		show_row(false)
		subject.visible = true
		var dir := subject.transform.basis * Vector3(-0.86, 0.0, 0.5).normalized()
		var at2 := subject.transform.origin + Vector3(0.0, 0.9, 0.0)
		cam.fov = 50.0
		cam.global_position = at2 + dir * ds + Vector3(0.0, 0.7, 0.0)
		cam.look_at(at2, Vector3.UP)
		cam.current = true
		return {"view": name, "distanceM": snappedf(cam.global_position.distance_to(at2), 0.001)}
	if name.begins_with("bay_lod_"):
		var d := float(name.trim_prefix("bay_lod_"))
		if not (d > 0.0):
			return {"error": "bay_lod_<metres>, not %s" % name}
		show_row(false)
		subject.visible = true
		var at := Vector3(0.0, 0.8, SUBJECT_Z)
		cam.fov = CHASE_FOV
		cam.global_position = at + Vector3(0.0, 0.6, d)
		cam.look_at(at, Vector3.UP)
		cam.current = true
		return {"view": name, "distanceM": d}
	return {"error": "unknown row view %s" % name}


## The row's draw calls in the colour pass and the shadow passes, by kind: every traffic body alone, each band alone
## (its colour band and its shadow-only band), from frame A/Bs (all off against one kind on).
func draw_calls(vp: Viewport) -> Dictionary:
	var out := {}
	show_row(false)
	await _frames(4)
	var base := _calls(vp)
	for n in traffic_nodes:
		n.visible = true
	await _frames(4)
	var t := _calls(vp)
	out["traffic"] = {"bodies": traffic_nodes.size(), "visible": t.x - base.x, "shadow": t.y - base.y,
		"perBody": snappedf(float(t.x - base.x) / maxf(traffic_nodes.size(), 1), 0.01)}
	for n in traffic_nodes:
		n.visible = false
	for b in 4:
		for n in band_nodes:
			n.visible = int(n.get_meta("band")) == b
		await _frames(4)
		var c := _calls(vp)
		out[BAND_MESH[b]] = {"instances": band_counts[b], "visible": c.x - base.x, "shadow": c.y - base.y}
		for n in band_nodes:
			n.visible = false
	show_row(true)
	await _frames(4)
	var all := _calls(vp)
	out["all"] = {"visible": all.x - base.x, "shadow": all.y - base.y}
	return out


func _calls(vp: Viewport) -> Vector2i:
	return Vector2i(int(vp.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE, Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME)),
		int(vp.get_render_info(Viewport.RENDER_INFO_TYPE_SHADOW, Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME)))


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame
