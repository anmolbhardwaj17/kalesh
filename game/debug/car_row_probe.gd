## Probes of a platform car's versions in the car bay (P2-330; game/scenes/carbay/carbay_row.gd,
## game/vehicles/platform/pack_models.gd), for the hook car(cmd) of game/debug/car_probe.gd. Read only: they build the
## bay's test row and pose the bay camera; nothing in the world moves.
##   row {car, parked, traffic, copies, calls}   builds the row (copies: more rows on the same spots, the cost
##                                       amplifier); with calls the draw calls by kind (a frame A/B each)
##   rowshow {on}                        shows or hides the row (the GPU cost A/B)
##   lod {d}                             the LOD subject at d metres in the chase camera's field of view: its outline
##                                       drawn flat with the engine's LOD choice against the same outline with every
##                                       mesh at level 0 (mesh_lod_threshold 0), as pixel masks of shown against
##                                       hidden; answers {distanceM, expected (the level the LOD keys give at this
##                                       width), outlinePx, diffPx, diffPct, missingPx (level 0 pixels the LOD leaves
##                                       empty: holes and gaps), extraPx}
## No class_name: loaded by path.
extends RefCounted

const PackModels := preload("res://vehicles/platform/pack_models.gd")


static func row(bay: Node, o: Dictionary, tree: SceneTree) -> Dictionary:
	var r: Dictionary = bay.make_row(str(o.get("car", "suv_mule")), int(o.get("parked", 40)), int(o.get("traffic", 16)), int(o.get("copies", 0)))
	if r.has("error"):
		return r
	if bool(o.get("calls", false)):
		# measured in the bay_row view (the row in front of the camera)
		bay.view("bay_row")
		r["drawCalls"] = await (bay.row as Node).draw_calls(tree.root.get_viewport())
	return r


static func lod(bay: Node, o: Dictionary, tree: SceneTree) -> Dictionary:
	if bay.row == null:
		return {"error": "no row: car('row') first"}
	var d := float(o.get("d", 10.0))
	var name := "bay_lod_%d" % int(d)
	var pose: Dictionary = bay.view(name)
	if pose.has("error"):
		return pose
	var vp := tree.root.get_viewport()
	var subject: MeshInstance3D = bay.row.subject
	var flat := StandardMaterial3D.new()
	flat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	flat.albedo_color = Color(1.0, 0.0, 1.0)
	# both sides, as the vehicle shaders draw them (cull_disabled)
	flat.cull_mode = BaseMaterial3D.CULL_DISABLED
	subject.material_override = flat
	var thr := vp.mesh_lod_threshold
	var masks := {}
	for mode in ["lod", "full"]:
		vp.mesh_lod_threshold = thr if mode == "lod" else 0.0
		subject.visible = false
		var off := await _grab(tree, vp)
		subject.visible = true
		var on := await _grab(tree, vp)
		masks[mode] = _diff_mask(off, on)
	vp.mesh_lod_threshold = thr
	subject.material_override = null
	await _frames(tree, 2)
	var a: PackedByteArray = masks.full
	var b: PackedByteArray = masks.lod
	var full := 0
	var missing := 0
	var extra := 0
	for i in a.size():
		full += a[i]
		if a[i] == 1 and b[i] == 0:
			missing += 1
		elif a[i] == 0 and b[i] == 1:
			extra += 1
	_save_masks(a, b, int(vp.get_visible_rect().size.x), int(vp.get_visible_rect().size.y), int(d))
	var w := float(vp.get_visible_rect().size.x)
	var h := float(vp.get_visible_rect().size.y)
	var cam := vp.get_camera_3d()
	var tan_h := tan(deg_to_rad(cam.fov) * 0.5) * w / h
	var px_per_m := w / (d * 2.0 * tan_h)
	var keys: Dictionary = PackModels.LOD_KEYS
	var expected := "lod0"
	for k: String in ["lod1", "lod2", "far"]:
		if float(keys[k]) * px_per_m < 1.0:
			expected = k
	return {"distanceM": d, "expected": expected, "pxPerM": snappedf(px_per_m, 0.01), "outlinePx": full, "diffPx": missing + extra,
		"diffPct": snappedf(100.0 * float(missing + extra) / maxf(full, 1.0), 0.01), "missingPx": missing, "extraPx": extra,
		"size": [int(w), int(h)]}


## The two outlines as one picture (harness/reports/vehicles/lod_mask_<d>.png, cropped to them and drawn 8 times
## over): grey where both cover, red where level 0 covers and the LOD does not (a hole or a gap), green the other way.
static func _save_masks(a: PackedByteArray, b: PackedByteArray, w: int, h: int, d: int) -> void:
	var lo := Vector2i(w, h)
	var hi := Vector2i(-1, -1)
	for i in a.size():
		if a[i] == 1 or b[i] == 1:
			lo = lo.min(Vector2i(i % w, i / w))
			hi = hi.max(Vector2i(i % w, i / w))
	if hi.x < 0:
		return
	var cw := hi.x - lo.x + 3
	var ch := hi.y - lo.y + 3
	var img := Image.create(cw, ch, false, Image.FORMAT_RGB8)
	img.fill(Color(0.06, 0.06, 0.07))
	for y in range(lo.y, hi.y + 1):
		for x in range(lo.x, hi.x + 1):
			var i := y * w + x
			var c := Color(0.06, 0.06, 0.07)
			if a[i] == 1 and b[i] == 1:
				c = Color(0.7, 0.7, 0.7)
			elif a[i] == 1:
				c = Color(1.0, 0.15, 0.1)
			elif b[i] == 1:
				c = Color(0.2, 1.0, 0.3)
			img.set_pixel(x - lo.x + 1, y - lo.y + 1, c)
	var k := clampi(800 / maxi(cw, 1), 1, 12)
	img.resize(cw * k, ch * k, Image.INTERPOLATE_NEAREST)
	var dir := ProjectSettings.globalize_path("res://").path_join("../harness/reports/vehicles")
	DirAccess.make_dir_recursive_absolute(dir)
	img.save_png(dir.path_join("lod_mask_%d.png" % d))


static func _grab(tree: SceneTree, vp: Viewport) -> Image:
	await _frames(tree, 3)
	await RenderingServer.frame_post_draw
	return vp.get_texture().get_image()


static func _diff_mask(a: Image, b: Image) -> PackedByteArray:
	var out := PackedByteArray()
	var w := a.get_width()
	var h := a.get_height()
	out.resize(w * h)
	var da := a.get_data()
	var db := b.get_data()
	var step := da.size() / (w * h)
	for i in w * h:
		var k := i * step
		if absi(da[k] - db[k]) + absi(da[k + 1] - db[k + 1]) + absi(da[k + 2] - db[k + 2]) > 24:
			out[i] = 1
	return out


static func _frames(tree: SceneTree, n: int) -> void:
	for i in n:
		await tree.process_frame
