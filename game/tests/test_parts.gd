## The shared part builders (P2-333, P2-334: game/vehicles/platform/body/parts/): the plate sheet (size, ink in the
## plate cell, a clear texel for the badge's sides, no real car maker), a lamp unit (depth, triangles, closed, its
## mount on the low beam), the lens lattice, the grille, a swept solid with no loose edge, the bumper sweep on a made-up
## path, the seated figure (bone lengths kept, the hand on the rim when it reaches), and the test saloon with all of it
## fitted: body_pack_check, 8 panes, the triangle limits, the bumper gaps, the mirror's fold hinge, the mounts the
## builders give. The lamp shell (round 2, lamp_shell.gd): the outline's columns keep the pocket's edges and space out on
## the flat face, a shell on a curved made-up skin is closed (the lens's edge dark), stands clear of the skin with the
## lens over the housing, wraps round the corner and keeps the head unit within its triangles; the fitted saloon's
## shells clear its skin.
extends RefCounted

const Sheet := preload("res://vehicles/platform/body/parts/plate_sheet.gd")
const Lamp := preload("res://vehicles/platform/body/parts/lamp.gd")
const Shell := preload("res://vehicles/platform/body/parts/lamp_shell.gd")
const Fit := preload("res://vehicles/platform/body/parts/fit.gd")
const Grille := preload("res://vehicles/platform/body/parts/grille.gd")
const Sweep := preload("res://vehicles/platform/body/parts/sweep.gd")
const Bumper := preload("res://vehicles/platform/body/parts/bumper.gd")
const Pose := preload("res://vehicles/platform/body/parts/seat_pose.gd")
const Plate := preload("res://vehicles/platform/body/parts/plate.gd")
const Geo := preload("res://vehicles/platform/pack_geo.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const PanelCheck := preload("res://vehicles/platform/body/panel_check.gd")

var t
var tree: SceneTree


func test_plate_sheet() -> void:
	var img := Sheet.image()
	t.ok(img.get_width() == 256 and img.get_height() == 128, "the sheet is 256 x 128 (%dx%d)" % [img.get_width(), img.get_height()])
	var ink := 0
	for y in range(Sheet.PLATE.position.y + 8, Sheet.PLATE.end.y - 8):
		for x in range(Sheet.PLATE.position.x + 24, Sheet.PLATE.end.x - 4):
			if img.get_pixel(x, y).get_luminance() < 0.3:
				ink += 1
	t.ok(ink > 600, "the plate's number is drawn (%d dark pixels)" % ink)
	var clear := img.get_pixel(250, 62)
	t.ok(clear.a < 0.01, "the badge's sides read a clear texel (alpha %.3f)" % clear.a)
	var badge := 0
	for y in range(Sheet.BADGE.position.y, Sheet.BADGE.end.y):
		for x in range(Sheet.BADGE.position.x, Sheet.BADGE.end.x):
			if img.get_pixel(x, y).a > 0.5:
				badge += 1
	t.ok(badge > 80, "the word mark is drawn (%d opaque pixels)" % badge)
	# the Maroota mark (P2-535): opaque over its whole oval (it hides the hollow an erased maker mark left), a chrome
	# ring and gusts on dark enamel, clear in the cell's corners
	var m := Sheet.MAROOTA
	var c := Vector2(m.position) + Vector2(m.size) * 0.5
	var hole := 0
	var bright := 0
	var dark := 0
	for y in range(m.position.y, m.end.y):
		for x in range(m.position.x, m.end.x):
			var q := (Vector2(x + 0.5, y + 0.5) - c) / (Vector2(m.size) * 0.5 - Vector2(3.0, 3.0))
			var px := img.get_pixel(x, y)
			if q.length() < 1.0:
				hole += 1 if px.a < 0.99 else 0
				bright += 1 if px.get_luminance() > 0.6 else 0
				dark += 1 if px.get_luminance() < 0.15 else 0
	t.ok(hole == 0, "the Maroota oval is opaque everywhere inside (%d see-through pixels)" % hole)
	t.ok(bright > 250 and dark > 900, "the Maroota mark: chrome ring and gusts (%d bright px) on enamel (%d dark px)" % [bright, dark])
	t.ok(img.get_pixel(m.position.x, m.position.y).a < 0.01 and img.get_pixel(m.end.x - 1, m.end.y - 1).a < 0.01, "the Maroota cell's corners are clear (the badge cuts to the oval)")
	# the hub cover (P2-638): the Mahabali mark on an enamel disc, opaque inside the disc, clear in the cell's corners
	var mc := Sheet.MARK_CAP
	var cc := Vector2(mc.position) + Vector2(mc.size) * 0.5
	var cap_hole := 0
	var cap_bright := 0
	for y in range(mc.position.y, mc.end.y):
		for x in range(mc.position.x, mc.end.x):
			var px := img.get_pixel(x, y)
			if (Vector2(x + 0.5, y + 0.5) - cc).length() < mc.size.x * 0.5 - 3.0:
				cap_hole += 1 if px.a < 0.99 else 0
				cap_bright += 1 if px.get_luminance() > 0.6 else 0
	t.ok(cap_hole == 0 and cap_bright > 60, "the hub cover disc is opaque (%d see-through px) with the chrome mark on it (%d bright px)" % [cap_hole, cap_bright])
	t.ok(img.get_pixel(mc.position.x, mc.position.y).a < 0.01, "the hub cover cell's corner is clear (the badge cuts to the disc)")
	t.ok(img.get_pixel(250, 62).a < 0.01, "the clear texel stays clear on the taller sheet")
	for w: String in Sheet.words():
		t.ok(not (w in Sheet.WORDS_BANNED), "no real car maker on the sheet: %s" % w)
	t.ok(absf(Sheet.text_units("AB") - 9.4) < 1e-4, "two glyphs are 9.4 grid units wide")


func _head_spec() -> Dictionary:
	return {"pid": "lamp_head_r", "idx": 5, "lens_idx": 6, "x": [0.13, 0.3], "y": [0.6, 0.72], "depth": 0.045, "end": "nose", "face_z": -0.9,
		"cells": [{"type": "reflector", "role": 2, "u": [0.0, 0.5]}, {"type": "projector", "role": 1, "u": [0.5, 1.0]}], "seg": 10}


## P2-467: a plate's level 0 is a grid of about 5 cm, so the dents bend it with the bumper; the far levels stay a slab,
## and every edge of the grid is shared (a closed slab: each edge used by exactly two triangles).
func test_plate_bends() -> void:
	var r := Plate.build({"idx": 7, "centre": Vector3(0.0, 0.5, -2.0), "dir": Vector3(0.0, 0.0, -1.0), "size": [0.43, 0.104], "thick": 0.004, "kind": "plate", "bend": true})
	var l0: Dictionary = r.levels[0]
	var v0 := (l0.verts as PackedVector3Array).size()
	t.ok(v0 > 40, "the plate's level 0 is a grid (%d vertices)" % v0)
	t.ok(int(r.tris) <= 200, "the plate stays in its 200 triangle budget (%d)" % int(r.tris))
	t.ok(((r.levels[2] as Dictionary).verts as PackedVector3Array).size() <= 24, "a far level stays one slab")
	var flat := Plate.build({"idx": 7, "centre": Vector3(0.0, 0.5, -2.0), "dir": Vector3(0.0, 0.0, -1.0), "size": [0.43, 0.104], "thick": 0.004, "kind": "plate"})
	t.ok(((flat.levels[0] as Dictionary).verts as PackedVector3Array).size() <= 24, "a plate without bend stays one slab")
	# closed: each edge (by its welded points) used by exactly two triangles
	var vs: PackedVector3Array = l0.verts
	var ix: PackedInt32Array = l0.idx
	var key := func(p: Vector3) -> String: return "%d,%d,%d" % [roundi(p.x * 1e4), roundi(p.y * 1e4), roundi(p.z * 1e4)]
	var edges := {}
	for i in range(0, ix.size(), 3):
		for e in 3:
			var a: String = key.call(vs[ix[i + e]])
			var b: String = key.call(vs[ix[i + (e + 1) % 3]])
			var k := a + "|" + b if a < b else b + "|" + a
			edges[k] = int(edges.get(k, 0)) + 1
	var open := 0
	for k: String in edges:
		if int(edges[k]) != 2:
			open += 1
	t.ok(open == 0, "the plate's grid slab is closed (%d edges not used twice)" % open)


func test_lamp_unit() -> void:
	var r := Lamp.build(_head_spec())
	t.ok(float(r.depth) >= 0.04, "a head lamp unit is 40 mm deep or more (%.1f mm)" % (float(r.depth) * 1000.0))
	t.ok(int(r.tris.lamp) <= 600, "a head lamp unit 600 triangles or less (%d)" % r.tris.lamp)
	t.ok(BodyPack.loose_edges(r.lamp[0]) == 0, "the bowls, bulb and projector are closed (%d loose)" % BodyPack.loose_edges(r.lamp[0]))
	t.ok(BodyPack.loose_edges(r.lens[0]) == 0, "the lens's open edge is dark (%d loose)" % BodyPack.loose_edges(r.lens[0]))
	var m: Vector3 = r.mount.pos
	t.ok(m.x > 0.215 and m.x < 0.3 and absf(m.y - 0.66) < 1e-4, "the mount is the low beam's cell centre (%s)" % m)
	t.ok((r.mount.dir as Vector3).z < -0.99, "a head lamp faces forward")
	# every lamp vertex carries its role; the lens sits in front of the bowls
	var roles := {}
	var cu: PackedByteArray = r.lamp[0].custom
	for i in cu.size() / 4:
		roles[cu[i * 4 + 3]] = true
	t.ok(roles.has(1) and roles.has(2), "the low and high beam roles (%s)" % [roles.keys()])
	var zmin := INF
	for p: Vector3 in r.lens[0].verts:
		zmin = minf(zmin, p.z)
	t.ok(zmin >= -0.9 - 1e-4, "the lens never stands proud of the face (%.4f)" % zmin)
	for lv in range(1, 4):
		t.ok(BodyPack.tris(r.lamp[lv]) <= BodyPack.tris(r.lamp[lv - 1]), "level %d has no more triangles" % lv)


## A made-up nose: flat at z -0.9 out to x 0.5, then round a 0.2 m plan corner (z grows back toward the side).
static func _nose(x: float, y: float) -> Vector3:
	var ax := absf(x)
	if ax <= 0.5:
		return Vector3(x, y, -0.9)
	if ax >= 0.69:
		return Vector3(x, y, NAN)
	var d := ax - 0.5
	return Vector3(x, y, -0.9 + 0.2 - sqrt(0.04 - d * d))


func _shell_spec(sx: float) -> Dictionary:
	var sp := _head_spec()
	sp["x"] = [0.13, 0.3] if sx > 0.0 else [-0.3, -0.13]
	sp["sx"] = sx
	sp["skin"] = _nose
	sp["shell"] = {"cols": [[0.118, 0.59, 0.73], [0.385, 0.59, 0.748], [0.6, 0.63, 0.765], [0.66, 0.7, 0.75]], "step": [0.08, 0.03],
		"corner_x": 0.5, "hole": {"x": [0.13, 0.3], "y": [0.6, 0.72]}, "tint": "clear",
		"strips": [{"pts": [[0.124, 0.61], [0.124, 0.725], [0.385, 0.738], [0.6, 0.752]], "w": 0.007, "cls": 5, "role": 1}],
		"chevrons": {"x": [0.4, 0.6], "n": 3, "slant": 0.0, "w": 0.006, "cls": 3, "role": 0}}
	return sp


func test_shell_columns() -> void:
	var sh: Dictionary = _shell_spec(1.0).shell
	var cols := Shell.columns(sh)
	var xs := cols.map(func(c: Array) -> float: return float(c[0]))
	t.ok(xs.has(0.13) and xs.has(0.3) and xs[0] == 0.118 and xs[xs.size() - 1] == 0.66, "the columns keep the pocket's edges and the ends (%s)" % [xs])
	var flat := 0
	var bend := 0
	for i in xs.size() - 1:
		var w: float = xs[i + 1] - xs[i]
		if xs[i] >= 0.5:
			bend = maxi(bend, int(w * 1000.0 + 0.5))
		else:
			flat = maxi(flat, int(w * 1000.0 + 0.5))
	t.ok(bend <= 30 and flat <= 80, "columns 3 cm or closer round the corner, 8 cm on the flat (%d, %d mm)" % [bend, flat])
	var r := Shell.rows([0.2, 0.59, 0.73], sh.hole)
	t.ok(r == [0.59, 0.6, 0.72, 0.73], "a column over the pocket samples its bottom and top (%s)" % [r])
	var bars := Shell.chevrons(sh.chevrons, cols)
	t.ok(bars.size() == 3 and (bars[0].pts as Array).size() == 2, "three LED bars (%d)" % bars.size())


func test_shell_unit() -> void:
	for sx: float in [1.0, -1.0]:
		var r := Lamp.build(_shell_spec(sx))
		var lamp: Dictionary = r.lamp[0]
		var lens: Dictionary = r.lens[0]
		t.ok(BodyPack.loose_edges(lamp) == 0 and BodyPack.loose_edges(lens) == 0, "the shell is closed, its open edges dark (%d, %d)" % [BodyPack.loose_edges(lamp), BodyPack.loose_edges(lens)])
		t.ok(int(r.tris.lamp) <= 600, "a head unit with its shell 600 triangles or less (%d)" % r.tris.lamp)
		t.ok(float(r.depth) >= 0.04, "40 mm deep or more from the lens (%.1f mm)" % (float(r.depth) * 1000.0))
		# the lens: proud of the skin (11 mm or more) everywhere, and out round the corner on the outline's side
		var low := INF
		var wrap := 0.0
		var off_side := 0
		var cl: PackedVector2Array = lens.uv2s
		for i in lens.verts.size():
			var p: Vector3 = lens.verts[i]
			if int(cl[i].x) != 5:
				continue
			var s := _nose(p.x, p.y)
			if absf(p.x) < 0.5:
				low = minf(low, s.z - p.z)
			wrap = maxf(wrap, p.z + 0.9)
			if p.x * sx <= 0.0:
				off_side += 1
		t.ok(off_side == 0, "every lens point on its own side (%d off)" % off_side)
		t.ok(low >= Shell.LENS_OFF - 1e-4, "the lens stands %.1f mm proud of the face (12 or more)" % (low * 1000.0))
		t.ok(wrap > 0.05, "the lens wraps back round the corner (%.0f mm)" % (wrap * 1000.0))
		# the strips' and the housing's roles: the light signature carries the low beam
		var roles := {}
		var cu: PackedByteArray = lamp.custom
		for i in cu.size() / 4:
			roles[cu[i * 4 + 3]] = true
		t.ok(roles.has(1) and roles.has(2) and roles.has(0), "the low beam, high beam and unlit parts (%s)" % [roles.keys()])
		for lv in range(1, 4):
			t.ok(BodyPack.tris(r.lamp[lv]) <= BodyPack.tris(r.lamp[lv - 1]), "shell level %d has no more triangles" % lv)


func test_lens_lattice() -> void:
	var tk := Lamp.ticks([0.0, 1.0, 0.42, 0.5, 0.5], 3)
	t.ok(tk.has(0.42) and tk.has(0.5) and tk[0] == 0.0 and tk[tk.size() - 1] == 1.0, "the lattice keeps every cell edge (%s)" % [tk])


func test_grille() -> void:
	var r := Grille.build({"idx": 9, "x": [-0.11, 0.11], "y": [0.6, 0.72], "depth": 0.05, "end": "nose", "face_z": -0.9, "slats": 4})
	t.ok(int(r.tris) <= 800, "the grille 800 triangles or less (%d)" % r.tris)
	t.ok(BodyPack.loose_edges(r.levels[0]) == 0, "the grille is closed")


func test_sweep_closed() -> void:
	var g := Geo.new()
	var pts := [Vector3(0, 0, 0), Vector3(0.1, 0.02, 0), Vector3(0.2, 0.0, 0.05)]
	Sweep.sweep(g, pts, [Vector3.UP, Vector3.UP, Vector3.UP], [Vector3.BACK, Vector3.BACK, Vector3.BACK], Sweep.rrect(0.03, 0.02, 0.006, 1))
	g.set_paint(Color.WHITE, 0, 1.0)
	var a := g.arrays()
	var dark := a.duplicate()
	t.ok(BodyPack.loose_edges(a) == 0, "a swept solid has no loose edge (%d)" % BodyPack.loose_edges(a))
	var ring := []
	for k in 12:
		var ang := TAU * k / 12.0
		ring.append(Vector3(cos(ang), sin(ang), 0.0) * 0.2)
	var g2 := Geo.new()
	var us := ring.map(func(p: Vector3) -> Vector3: return p.normalized())
	Sweep.sweep(g2, ring, us, us.map(func(_u: Vector3) -> Vector3: return Vector3.BACK), Sweep.circle(0.015, 6), true)
	t.ok(BodyPack.loose_edges(g2.arrays()) == 0, "a closed ring (a wheel's rim) has no loose edge")
	dark.clear()


func test_bumper_sweep() -> void:
	# a made-up nose: the top line round a plan corner onto the face, the section from the side
	var path := PackedVector3Array()
	for k in 9:
		var a := PI * 0.5 * k / 8.0
		path.append(Vector3(0.6 + cos(a) * 0.2, 0.5, -2.0 - sin(a) * 0.2))
	path.append(Vector3(0.0, 0.5, -2.2))
	var bottom := PackedFloat32Array()
	bottom.resize(path.size())
	bottom.fill(0.25)
	var sec := PackedVector2Array([Vector2(0, 0), Vector2(0.005, -0.08), Vector2(0.0, -0.18), Vector2(-0.05, -0.24), Vector2(-0.15, -0.25)])
	var errs := []
	var m: RefCounted = Bumper.build({"id": "bumper_f", "path": path, "bottom": bottom, "section": sec, "n_path": 10, "n_sec": 6,
		"holes": [{"id": "fog", "x": [0.2, 0.3], "y": [0.36, 0.43], "depth_m": 0.04}], "borders": true,
		"across": func(_p: Vector3) -> String: return "panel_f", "rear_across": "wing_fr"}, errs)
	t.ok(m != null and errs.is_empty(), "the bumper builds (%s)" % [errs])
	var tris: int = m.tris.size() / 3
	t.ok(tris > 100 and tris <= 1500, "the bumper skin %d triangles" % tris)
	# the face at the centre faces forward, the rear end faces out to the side
	var front := 0
	var side := 0
	for v in m.pos.size():
		var p: Vector3 = m.pos[v]
		if absf(p.x) < 0.05 and p.y > 0.4:
			front += 1 if (m.nrm[v] as Vector3).z < -0.8 else 0
		if p.x > 0.79 and p.y > 0.4:
			side += 1 if (m.nrm[v] as Vector3).x > 0.8 else 0
	t.ok(front > 0 and side > 0, "normals out of the body (front %d, side %d)" % [front, side])
	var pockets := 0
	var kinds := {}
	for k: String in m.edge_kind:
		kinds[str(m.edge_kind[k].kind)] = true
		if str(m.edge_kind[k].kind) == "pocket":
			pockets += 1
	t.ok(kinds.has("panel") and kinds.has("under") and pockets >= 8, "edge kinds panel, under and two pockets' rims (%s, %d)" % [kinds.keys(), pockets])
	# mirrored: a vertex at x has one at -x
	var lefts := 0
	for v in m.pos.size():
		if (m.pos[v] as Vector3).x < -0.5:
			lefts += 1
	t.ok(lefts > 10, "the left half is built (%d vertices)" % lefts)


func test_seat_pose() -> void:
	var w := {"c": Vector3(0.38, 0.93, 1.0), "r": 0.185, "n": Vector3(0.0, sin(deg_to_rad(25.0)), cos(deg_to_rad(25.0)))}
	var p := Pose.pose({"hip": Vector3(0.38, 0.57, 1.36), "back_deg": 21.0, "wheel": w, "floor_y": 0.31, "pedal_z": 0.5})
	t.ok(bool(p.hands_on), "the hands reach the wheel")
	for i in 2:
		var ua: float = (p.shoulders[i] as Vector3).distance_to(p.elbows[i])
		var fa: float = (p.elbows[i] as Vector3).distance_to(p.hands[i])
		t.ok(absf(ua - Pose.UPPER_ARM) < 1e-3 and absf(fa - Pose.FOREARM) < 1e-3, "arm bones keep their lengths (%.3f, %.3f)" % [ua, fa])
		t.ok(absf(Pose.rim_dist(p.hands[i], w, 0.0)) < 1e-3, "a hand on the rim (%.4f m)" % Pose.rim_dist(p.hands[i], w, 0.0))
		var th: float = ((p.hip as Vector3) + Vector3((-1.0 if i == 0 else 1.0) * Pose.HIP_HALF, 0, 0)).distance_to(p.knees[i])
		t.ok(absf(th - Pose.THIGH) < 1e-3, "the thigh keeps its length (%.3f)" % th)
	t.ok((p.hands[0] as Vector3).x < (p.hands[1] as Vector3).x, "the left hand on the left of the rim")
	var rise: float = (p.head_top as Vector3).y - 0.57
	t.ok(rise > 0.7 and rise < 0.8, "a 1.7 m adult's head top 0.70 to 0.80 m over the hip point (%.3f)" % rise)


static func _in_recess(body: Dictionary, p: Vector3) -> bool:
	for rc: Dictionary in body.panels.recesses:
		if absf(p.x) >= float(rc.x[0]) - 0.004 and absf(p.x) <= float(rc.x[1]) + 0.004 and p.y >= float(rc.y[0]) - 0.004 and p.y <= float(rc.y[1]) + 0.004:
			return true
	return false


func _saloon() -> Dictionary:
	var rep: Dictionary = PlatformCars.build("test_saloon").report
	return BodyPack.load_id("test_saloon", {"frontAxleZ": float(rep.hardpoints.frontAxleZ), "tyreR": float(rep.ride.tyreRadiusM),
		"archUpF": float(rep.arch.front.centreUpM), "archUpR": float(rep.arch.rear.centreUpM)})


func test_saloon_fitted() -> void:
	var pk := _saloon()
	var c := BodyPack.check(pk)
	t.ok(c.ok, "the fitted test saloon passes body_pack_check (%s)" % [c.errors])
	t.ok((pk.fittings.errors as Array).is_empty(), "the fitter has no errors (%s)" % [pk.fittings.errors])
	var panes := 0
	var glass := 0
	for id: String in pk.order:
		if id.begins_with("glass_"):
			panes += 1
			glass += BodyPack.tris(pk.parts[id].levels[0])
	t.ok(panes == 8 and glass <= 1200, "8 glass panes, %d triangles (1,200 or less)" % glass)
	var st: Dictionary = pk.fittings.stats
	t.ok(int(st.lamp_head.max) <= 600 and int(st.lamp_tail.max) <= 400 and int(st.grille.max) <= 800, "lamp units and grille within their triangles (%s)" % [[st.lamp_head.max, st.lamp_tail.max, st.grille.max]])
	for id: String in ["bumper_f", "bumper_r"]:
		t.ok(BodyPack.tris(pk.parts[id].levels[0]) <= 1500, "%s 1,500 triangles or less (%d)" % [id, BodyPack.tris(pk.parts[id].levels[0])])
	t.ok(int(st.mirror.max) <= 300 and int(st.interior.tris) + int(st.door_card.tris) <= 3500 and int(st.interior_traffic.tris) <= 300,
		"mirror, interior and traffic interior within their triangles (%s)" % [[st.mirror.max, int(st.interior.tris) + int(st.door_card.tris), st.interior_traffic.tris]])
	var gaps := PanelCheck.gaps(pk.parts)
	t.ok(int(gaps.bumper.n) > 20 and float(gaps.bumper.minMm) >= 5.0 and float(gaps.bumper.maxMm) <= 7.0, "bumper gaps 5 to 7 mm (%s)" % [gaps.bumper])
	var mm: Dictionary = pk.parts.mirror_l.mount
	t.ok(str(mm.kind) == "hinge" and str(mm.parent) == "door_fl" and absf((mm.axis as Vector3).y) > 0.99, "the left mirror folds about a vertical pivot on its door")
	# the shells stand clear of the skin they sit on: no lamp or lens point of a shell under it (the pockets aside)
	var body: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/vehicles/platform/bodies/test_saloon.json"))
	for pair: Array in [["lamp_head_r", "panel_f", "wing_fr", "nose"], ["lamp_tail_l", "panel_r", "quarter_l", "tail"]]:
		var f := Fit.skin({"parts": pk.parts, "body": body}, [pair[1], pair[2]], pair[3])
		var want := -1.0 if pair[3] == "nose" else 1.0
		var under := 0
		var n := 0
		for id: String in [pair[0], "lens_" + pair[0]]:
			var lv: Dictionary = pk.parts[id].levels[0]
			var cl: PackedVector2Array = lv.uv2s
			var vv: PackedVector3Array = lv.verts
			for i in vv.size():
				# the shell's housing, strips and lens (the pocket's bowls lie under the face by design; the dark feet and
				# the bezel go a little under it)
				if int(cl[i].x) == 2 or _in_recess(body, vv[i]):
					continue
				var s: Vector3 = f.call(vv[i].x, vv[i].y)
				if is_nan(s.z):
					continue
				n += 1
				if (vv[i].z - s.z) * want < 0.002:
					under += 1
		t.ok(n > 50 and under == 0, "%s stands 2 mm or more proud of its skin (%d of %d points under)" % [pair[0], under, n])
	for k: String in ["seat_driver", "steering_wheel", "eye_driver", "handle_door_fl", "lamp_head_l", "plate_f"]:
		t.ok((pk.mounts as Dictionary).has(k), "mount %s" % k)
	var eye: Vector3 = pk.mounts.eye_driver.pos
	var hip: Vector3 = pk.mounts.seat_driver.pos
	t.ok(eye.y > hip.y + 0.55 and eye.x == hip.x, "the driver's eye over the driver's seat (%s over %s)" % [eye, hip])
