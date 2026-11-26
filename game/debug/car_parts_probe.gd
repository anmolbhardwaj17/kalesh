## The part builder probes of the hook car(cmd) (P2-333, P2-334; game/debug/car_probe.gd hands these on): read only
## apart from a reference figure it may seat in the car (a debug mesh, no collider).
##   parts                the add-on parts of the player's body pack (parts/fit.gd): per builder its parts and
##                        triangles (the largest part's too), the glass panes and their triangles, the lenses, the
##                        roof's rubber edge widths round the glass (mm), each lamp unit's depth and its mount, the
##                        head lamps' real lights against their mounts (mm), the bumper gaps to the body
##                        (panel_check.gd gaps), the body pack's whole triangles, the plate sheet's words
##   sheet {file}         writes the plate sheet (parts/plate_sheet.gd) to a PNG (harness/reports/vehicles/plate_sheet.png
##                        by default) and a 4x copy beside it
##   figure {on, seat}    seats the 1.7 m reference figure (parts/seat_pose.gd) at a seat mount (seat_driver): its
##                        head's clearance under the roof (a ray up from the head's top against the roof's
##                        triangles), each hand's distance to the wheel's rim; on false takes it out
## No class_name: loaded by path.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const PanelCheck := preload("res://vehicles/platform/body/panel_check.gd")
const Sheet := preload("res://vehicles/platform/body/parts/plate_sheet.gd")
const Pose := preload("res://vehicles/platform/body/parts/seat_pose.gd")


static func parts(v: Node) -> Dictionary:
	var kit: RefCounted = v.get("body_kit")
	var pack: Dictionary = kit.pack
	var fitting: Dictionary = pack.get("fittings", {})
	var panes := []
	var glass_tris := 0
	var lens_tris := 0
	var by := {}
	var total := 0
	for id: String in pack.order:
		var t := BodyPack.tris(pack.parts[id].levels[0])
		by[id] = t
		total += t
		if id.begins_with("glass_"):
			panes.append(id)
			glass_tris += t
		elif id.begins_with("lens_"):
			lens_tris += t
	# the rubber edge: the roof's rubber chains, from the skin's edge to the glass rim, across the slot
	var rub := []
	var roof: Dictionary = pack.parts.get("roof", {})
	for ch: Dictionary in roof.get("chains", []):
		if str(ch.kind) == "rubber":
			# the dark band seen from outside: from the roll's end (where the rubber starts) to the glass rim,
			# across the surface (the set in left out)
			var p: Array = ch.pts
			var d: Vector3 = (p[4] as Vector3) - (p[3] as Vector3)
			var n: Vector3 = ch.N
			rub.append((d - n * d.dot(n)).length() * 1000.0)
	rub.sort()
	var lamps := {}
	var lean: Node3D = v.get_node("Lean")
	for id: String in pack.order:
		if (id.begins_with("lamp_") or id.begins_with("ind_")) and pack.mounts.has(id):
			var m: Dictionary = pack.mounts[id]
			lamps[id] = {"depthMm": snappedf(float(m.get("depth_m", 0.0)) * 1000.0, 0.1), "role": m.get("role", 0), "mount": _v((m.pos as Vector3) + kit.offset)}
	var pool := []
	for sp: SpotLight3D in kit.pool:
		var side := str(sp.name).trim_prefix("PoolLight_")
		var mm: Dictionary = kit.mount("lamp_head_" + side)
		var lp := lean.global_transform.affine_inverse() * sp.global_position
		# the lamp's own light centre (P2-341): its lit pieces in the pack (low beam role, light in the file's colour), in
		# the Lean frame; the front of them, as the intake measures it
		var lc: Variant = _light_centre(pack, "lamp_head_" + side, kit.offset)
		pool.append({"light": str(sp.name), "toMountMm": snappedf(lp.distance_to(mm.pos) * 1000.0, 0.01), "energy": snappedf(sp.light_energy, 0.001),
			"toLightMm": snappedf(lp.distance_to(lc) * 1000.0, 0.01) if lc is Vector3 else null, "lightCentre": _v(lc) if lc is Vector3 else null,
			"visible": sp.visible, "dirErrDeg": snappedf(rad_to_deg((-sp.global_basis.z).angle_to(lean.global_basis * (mm.dir as Vector3))), 0.01)})
	var gaps := PanelCheck.gaps(pack.parts)
	return {"stats": fitting.get("stats", {}), "errors": fitting.get("errors", []), "glass": {"panes": panes, "count": panes.size(), "tris": glass_tris},
		"lensTris": lens_tris, "rubberMm": {"n": rub.size(), "min": snappedf(rub[0], 0.01) if rub.size() > 0 else null, "max": snappedf(rub[rub.size() - 1], 0.01) if rub.size() > 0 else null,
		"median": snappedf(rub[rub.size() / 2], 0.01) if rub.size() > 0 else null}, "lamps": lamps, "pool": pool,
		"bumperGaps": gaps.bumper, "panelGaps": gaps.panel, "partTris": by, "bodyTris": total,
		"sheet": {"words": Sheet.words(), "size": [Sheet.W, Sheet.H], "banned": Sheet.WORDS_BANNED.filter(func(w: String) -> bool: return w in Sheet.words())}}


## The centre of a lamp part's lit low beam pieces (role 1 in CUSTOM0.a, a linear colour channel 0.5 or more, as the
## intake's emitterOf reads the levels' linear colours; the pack's COLOR is sRGB) at their front
## (least z) in the Lean frame, or null.
static func _light_centre(pack: Dictionary, id: String, off: Vector3) -> Variant:
	if not pack.parts.has(id):
		return null
	var lv: Dictionary = pack.parts[id].levels[0]
	var cu: PackedByteArray = lv.custom
	var s := Vector2.ZERO
	var z := INF
	var n := 0
	for j in (lv.verts as PackedVector3Array).size():
		var c: Color = (lv.cols[j] as Color).srgb_to_linear()
		if cu[j * 4 + 3] % 64 != 1 or maxf(c.r, maxf(c.g, c.b)) < 0.5:
			continue
		var p: Vector3 = lv.verts[j]
		s += Vector2(p.x, p.y)
		z = minf(z, p.z)
		n += 1
	return Vector3(s.x / n, s.y / n, z) + off if n >= 8 else null


static func sheet(o: Dictionary) -> Dictionary:
	var f := str(o.get("file", ""))
	if f == "":
		# the repo's reports folder (the game project is game/ in the repo)
		f = ProjectSettings.globalize_path("res://").path_join("../harness/reports/vehicles/plate_sheet.png").simplify_path()
		DirAccess.make_dir_recursive_absolute(f.get_base_dir())
	var img := Sheet.image()
	var big := img.duplicate() as Image
	big.clear_mipmaps()
	var err := big.save_png(f)
	var x4 := big.duplicate() as Image
	x4.resize(Sheet.W * 4, Sheet.H * 4, Image.INTERPOLATE_NEAREST)
	x4.save_png(f.get_basename() + "_x4.png")
	return {"file": f, "x4": f.get_basename() + "_x4.png", "ok": err == OK, "words": Sheet.words()}


static func figure(v: Node, o: Dictionary) -> Dictionary:
	var kit: RefCounted = v.get("body_kit")
	var lean: Node3D = v.get_node("Lean")
	var old := lean.get_node_or_null("RefFigure")
	if old != null:
		lean.remove_child(old)
		old.free()
	if not bool(o.get("on", true)):
		return {"figure": false}
	var pack: Dictionary = kit.pack
	var info: Dictionary = (pack.get("fittings", {}) as Dictionary).get("interior", {})
	var seat := str(o.get("seat", "seat_driver"))
	var sm: Dictionary = kit.mount(seat)
	if sm.is_empty() or info.is_empty():
		return {"error": "no %s mount or no interior" % seat}
	var off: Vector3 = kit.offset
	var w: Dictionary = info.wheel
	var wl := {"c": (w.c as Vector3) + off, "r": w.r, "n": w.n}
	var pose := Pose.pose({"hip": sm.pos, "back_deg": float(o.get("back_deg", 21.0)), "wheel": wl if seat == "seat_driver" else null,
		"floor_y": float(info.pose.ankles[0].y) - 0.09, "pedal_z": (info.pose.ankles[0] as Vector3).z + off.z})
	var root := Node3D.new()
	root.name = "RefFigure"
	lean.add_child(root)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.55, 0.35, 0.22)
	mat.roughness = 0.8
	var cloth := StandardMaterial3D.new()
	cloth.albedo_color = Color(0.25, 0.42, 0.6)
	cloth.roughness = 0.9
	var bone := func(a: Vector3, b: Vector3, r: float, m: Material) -> void:
		var mi := MeshInstance3D.new()
		var cm := CapsuleMesh.new()
		cm.radius = r
		cm.height = maxf(a.distance_to(b) + r * 2.0, r * 2.0 + 0.001)
		mi.mesh = cm
		mi.material_override = m
		var d := (b - a).normalized()
		var bas := Basis(Quaternion(Vector3.UP, d)) if absf(d.dot(Vector3.UP)) < 0.9999 else Basis.IDENTITY
		mi.transform = Transform3D(bas, (a + b) * 0.5)
		root.add_child(mi)
	bone.call(pose.hip, pose.neck, 0.13, cloth)
	for i in 2:
		bone.call(pose.shoulders[i], pose.elbows[i], 0.045, cloth)
		bone.call(pose.elbows[i], pose.hands[i], 0.038, mat)
		var hx := (pose.hip as Vector3) + Vector3((-1.0 if i == 0 else 1.0) * Pose.HIP_HALF, 0.0, 0.0)
		bone.call(hx, pose.knees[i], 0.07, cloth)
		bone.call(pose.knees[i], pose.ankles[i], 0.05, cloth)
	var head := MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radius = Pose.HEAD_R
	sph.height = Pose.HEAD_R * 2.0
	head.mesh = sph
	head.material_override = mat
	head.position = pose.head
	root.add_child(head)
	# the head's clearance: a ray up from its top against the roof's triangles (pack space)
	var top: Vector3 = (pose.head_top as Vector3) - off
	var roof: Dictionary = pack.parts.roof.levels[0]
	var vv: PackedVector3Array = roof.verts
	var ix: PackedInt32Array = roof.idx
	var best := INF
	for t in ix.size() / 3:
		var hit: Variant = Geometry3D.ray_intersects_triangle(top, Vector3.UP, vv[ix[t * 3]], vv[ix[t * 3 + 1]], vv[ix[t * 3 + 2]])
		if hit is Vector3:
			best = minf(best, (hit as Vector3).y - top.y)
	var hands := []
	for i in 2:
		hands.append(snappedf(Pose.rim_dist(pose.hands[i], wl, float(w.get("tube", 0.016))) * 1000.0, 0.1) if seat == "seat_driver" else null)
	return {"figure": true, "seat": seat, "hip": _v(sm.pos), "headTop": _v(pose.head_top), "headUnderRoofCm": snappedf(best * 100.0, 0.01) if is_finite(best) else null,
		"handsToRimMm": hands, "handsOn": pose.hands_on, "eye": _v(pose.eye), "eyeMount": _v(kit.mount("eye_driver").pos) if seat == "seat_driver" else null,
		"reachM": pose.reach_m}


static func _v(p: Vector3) -> Array:
	return [snappedf(p.x, 0.0001), snappedf(p.y, 0.0001), snappedf(p.z, 0.0001)]
