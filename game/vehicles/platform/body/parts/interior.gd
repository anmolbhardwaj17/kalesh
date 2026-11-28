## The interior tub (P2-334, harness/design/VEHICLE_PLATFORM.md sections 7 to 9): dashboard (with its binnacle, vents
## and centre console), steering wheel on its column, pedals, gear lever and handbrake, five seats with headrests (two
## front buckets with bolsters, a rear bench for three), floor, parcel shelf, sun visors and the rear view mirror; the
## door cards come per door (`card`), mounted on their doors. Class 4 (interior: its back faces are not drawn), every
## piece a closed solid. Level 0 the player's car (3,500 triangles or less), level 1 the traffic version (300 or less:
## a box each for the floor, dash, seats and headrests and a six sided wheel), levels 2 and 3 empty (past 60 m nothing
## shows through the glass). Built from the body file's `fittings.interior` (loft frame z, moved by `off` to pack
## space). Answers {levels, mounts: {seat_*, steering_wheel, eye_driver}, wheel: {c, r, n, tube}, tris: [per level]}.
## No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")
const Sweep := preload("res://vehicles/platform/body/parts/sweep.gd")
const Pose := preload("res://vehicles/platform/body/parts/seat_pose.gd")

const CLS := 4
const COL_DASH := Color(0.13, 0.13, 0.14)
const COL_DASH_TOP := Color(0.09, 0.09, 0.1)
const COL_SEAT := Color(0.46, 0.42, 0.37)
const COL_SEAT_DARK := Color(0.3, 0.28, 0.26)
const COL_FLOOR := Color(0.1, 0.1, 0.1)
const COL_SHELF := Color(0.16, 0.16, 0.17)
const COL_WHEEL := Color(0.05, 0.05, 0.055)
const COL_METAL := Color(0.5, 0.5, 0.52)
const COL_CARD := Color(0.22, 0.21, 0.2)
const TUBE := 0.016


static func build(spec: Dictionary, idx: int, off: Vector3) -> Dictionary:
	var S: Dictionary = spec.seats
	var hy := float(S.hip_y)
	var ct := float(S.cushion_top_y)
	var back := float(S.get("back_deg", 21.0))
	var fz := float(S.front_z) + off.z
	var rz := float(S.rear_z) + off.z
	var fx := float(S.front_x)
	var rx := float(S.rear_x)
	var W: Dictionary = spec.wheel
	var tilt := deg_to_rad(float(W.get("tilt_deg", 25.0)))
	var wn := Vector3(0.0, sin(tilt), cos(tilt))
	var wheel := {"c": Vector3(float(W.x), float(W.y), float(W.z) + off.z), "r": float(W.r), "n": wn, "tube": TUBE}
	var fl: Dictionary = spec.floor
	var floor_y := float(fl.y)
	var pedal_z := float(spec.get("pedal_z", -0.82)) + off.z
	var pose := Pose.pose({"hip": Vector3(fx, hy, fz), "back_deg": back, "wheel": wheel, "floor_y": floor_y, "pedal_z": pedal_z})
	var levels := []
	var tris := []
	for lv in 4:
		var g := Geo.new()
		g.set_part(idx, 0.0, 0)
		if lv == 0:
			_full(g, spec, off, wheel, fz, rz, fx, rx, hy, ct, back)
		elif lv == 1:
			_traffic(g, spec, off, wheel, fz, rz, fx, rx, ct, back)
		levels.append(g.arrays())
		tris.append(g.tri_count())
	var fwd := Vector3.FORWARD
	var mounts := {
		"seat_driver": {"pos": Vector3(fx, hy, fz), "dir": fwd}, "seat_front": {"pos": Vector3(-fx, hy, fz), "dir": fwd},
		"seat_rear_l": {"pos": Vector3(-rx, hy - 0.02, rz), "dir": fwd}, "seat_rear_c": {"pos": Vector3(0.0, hy, rz), "dir": fwd},
		"seat_rear_r": {"pos": Vector3(rx, hy - 0.02, rz), "dir": fwd},
		"steering_wheel": {"pos": wheel.c, "dir": wn, "r": float(W.r)}, "eye_driver": {"pos": pose.eye, "dir": fwd},
	}
	return {"levels": levels, "mounts": mounts, "wheel": wheel, "pose": pose, "tris": tris}


## A seat: cushion, backrest leaning back `back` degrees about its foot, headrest; bolsters when `bolster`.
static func _seat(g: Geo, x: float, w: float, z: float, ct: float, back: float, bolster: bool, heads: Array, lv: int) -> void:
	var r := 0.02 if lv == 0 else 0.0
	g.set_paint(COL_SEAT, CLS, 0.85)
	# the cushion: its top at ct, from z - 0.2 (the front) to z + 0.28
	g.cbox_in(Basis(Vector3.RIGHT, deg_to_rad(6.0)), Vector3(x, ct - 0.07, z + 0.03), Vector3(w, 0.14, 0.5), r, 0.6)
	# the backrest from its foot just behind the hip
	var b := Basis(Vector3.RIGHT, -deg_to_rad(back))
	var foot := Vector3(x, ct - 0.02, z + 0.24)
	var up := b * Vector3.UP
	g.cbox_in(b, foot + up * 0.32 + b * Vector3(0, 0, 0.05), Vector3(w, 0.64, 0.11), r, 0.6)
	if bolster and lv == 0:
		g.set_paint(COL_SEAT_DARK, CLS, 0.8)
		for s: float in [-1.0, 1.0]:
			g.cbox_in(b, foot + up * 0.28 + b * Vector3(s * (w * 0.5 - 0.035), 0, -0.01), Vector3(0.07, 0.5, 0.06), 0.0)
			g.cbox_in(Basis(Vector3.RIGHT, deg_to_rad(6.0)), Vector3(x + s * (w * 0.5 - 0.035), ct + 0.005, z + 0.03), Vector3(0.07, 0.05, 0.44), 0.0)
	g.set_paint(COL_SEAT_DARK, CLS, 0.85)
	for hx: float in heads:
		g.cbox_in(b, foot + up * 0.72 + b * Vector3(hx - x, 0, 0.07), Vector3(0.25, 0.17, 0.09), r * 1.5, 0.6)
		if lv == 0:
			g.set_paint(COL_METAL, CLS, 0.8)
			for s: float in [-0.06, 0.06]:
				g.cbox_in(b, foot + up * 0.64 + b * Vector3(hx - x + s, 0, 0.07), Vector3(0.012, 0.06, 0.012), 0.0)
			g.set_paint(COL_SEAT_DARK, CLS, 0.85)


static func _full(g: Geo, spec: Dictionary, off: Vector3, wheel: Dictionary, fz: float, rz: float, fx: float, rx: float,
		hy: float, ct: float, back: float) -> void:
	var fl: Dictionary = spec.floor
	var fy := float(fl.y)
	var fzr: Array = fl.z
	# the floor and the tunnel
	g.set_paint(COL_FLOOR, CLS, 0.6)
	g.cbox_in(Basis.IDENTITY, Vector3(0.0, fy - 0.01, (float(fzr[0]) + float(fzr[1])) * 0.5 + off.z), Vector3(float(fl.x) * 2.0, 0.02, float(fzr[1]) - float(fzr[0])), 0.0)
	g.cbox_in(Basis.IDENTITY, Vector3(0.0, fy + 0.05, (float(fzr[0]) + 1.0) * 0.5 + off.z), Vector3(0.22, 0.1, 1.0 - float(fzr[0])), 0.03, 0.6)
	# the dashboard: the main body, its top, the binnacle over the wheel, vents, the centre stack and console
	var D: Dictionary = spec.dash
	var dz: Array = D.z
	var dy: Array = D.y
	var dx := float(D.x)
	var z0 := float(dz[0]) + off.z
	var z1 := float(dz[1]) + off.z
	g.set_paint(COL_DASH, CLS, 0.75)
	g.cbox_in(Basis.IDENTITY, Vector3(0.0, (float(dy[0]) + float(dy[1]) - 0.06) * 0.5, (z0 + z1) * 0.5), Vector3(dx * 2.0, float(dy[1]) - float(dy[0]) - 0.06, z1 - z0), 0.03, 0.5)
	g.set_paint(COL_DASH_TOP, CLS, 0.7)
	g.cbox_in(Basis(Vector3.RIGHT, deg_to_rad(-8.0)), Vector3(0.0, float(dy[1]) - 0.035, (z0 + z1) * 0.5 - 0.02), Vector3(dx * 2.0 - 0.04, 0.06, z1 - z0 + 0.04), 0.025, 0.5)
	var wc: Vector3 = wheel.c
	g.cbox_in(Basis(Vector3.RIGHT, deg_to_rad(-12.0)), Vector3(wc.x, float(dy[1]) + 0.02, z1 - 0.06), Vector3(0.34, 0.07, 0.16), 0.03, 0.5)
	g.set_paint(Color(0.03, 0.03, 0.035), CLS, 0.5)
	for vx: float in [-0.62, -0.1, 0.1, 0.62]:
		g.cbox_in(Basis.IDENTITY, Vector3(vx, float(dy[1]) - 0.11, z1 + 0.003), Vector3(0.1, 0.045, 0.012), 0.004, 0.5)
	g.set_paint(COL_DASH, CLS, 0.7)
	g.cbox_in(Basis(Vector3.RIGHT, deg_to_rad(-15.0)), Vector3(0.0, (fy + float(dy[1])) * 0.5 - 0.06, z1 + 0.06), Vector3(0.24, float(dy[1]) - fy - 0.2, 0.14), 0.02, 0.5)
	g.cbox_in(Basis.IDENTITY, Vector3(0.0, fy + 0.17, (z1 + fz) * 0.5 + 0.2), Vector3(0.2, 0.08, fz - z1), 0.02, 0.5)
	# the steering wheel: rim, three spokes, hub, column
	var n: Vector3 = wheel.n
	var up_w := (Vector3.UP - n * Vector3.UP.dot(n)).normalized()
	var x_w := up_w.cross(n).normalized()
	var R := float(wheel.r)
	g.set_paint(COL_WHEEL, CLS, 0.8)
	var ring := []
	var us := []
	var vs := []
	# the spec's `wheel.sides` (P2-667: an imported pack's cabin takes 24, at the cockpit view's 0.5 m twelve read as a
	# polygon; a code pack's budget keeps 12)
	var sides := int((spec.wheel as Dictionary).get("sides", 12))
	for k in sides:
		var a := TAU * k / float(sides)
		var d := up_w * cos(a) + x_w * sin(a)
		ring.append(wc + d * R)
		us.append(d)
		vs.append(n)
	Sweep.sweep(g, ring, us, vs, Sweep.circle(TUBE, 6), true)
	for a: float in [PI * 0.5, -PI * 0.5, PI]:
		var d := up_w * cos(a) + x_w * sin(a)
		var sp := [wc + d * 0.045 - n * 0.02, wc + d * (R - 0.01)]
		var side := d.cross(n).normalized()
		Sweep.sweep(g, sp, [side, side], [n, n], Sweep.rrect(0.04, 0.014, 0.005, 1))
	g.cbox_in(Basis(x_w, up_w, n), wc - n * 0.025, Vector3(0.11, 0.09, 0.05), 0.015, 0.5)
	g.set_paint(COL_DASH, CLS, 0.6)
	Sweep.sweep(g, [wc - n * 0.04, wc - n * 0.26], [x_w, x_w], [up_w, up_w], Sweep.circle(0.03, 6))
	# pedals, the gear lever and the handbrake
	g.set_paint(COL_METAL, CLS, 0.7)
	var pz := float(spec.get("pedal_z", -0.82)) + off.z
	for px: float in [fx - 0.16, fx - 0.02, fx + 0.1]:
		g.cbox_in(Basis(Vector3.RIGHT, deg_to_rad(-30.0)), Vector3(px, fy + 0.12, pz), Vector3(0.06 if px < fx + 0.05 else 0.08, 0.08, 0.012), 0.0)
	g.set_paint(COL_WHEEL, CLS, 0.8)
	var gb := Vector3(0.0, fy + 0.21, z1 + 0.32)
	Sweep.sweep(g, [gb, gb + Vector3(0, 0.12, 0.02)], [Vector3.RIGHT, Vector3.RIGHT], [Vector3.BACK, Vector3.BACK], Sweep.circle(0.008, 6))
	g.cbox_in(Basis.IDENTITY, gb + Vector3(0, 0.14, 0.02), Vector3(0.04, 0.045, 0.045), 0.015, 0.5)
	var hb := Vector3(0.0, fy + 0.22, fz - 0.05)
	Sweep.sweep(g, [hb, hb + Vector3(0, 0.05, 0.2)], [Vector3.RIGHT, Vector3.RIGHT], [Vector3.UP, Vector3.UP], Sweep.rrect(0.03, 0.025, 0.008, 1))
	# the seats: two front buckets and the rear bench with three headrests
	_seat(g, fx, 0.5, fz, ct, back, true, [fx], 0)
	_seat(g, -fx, 0.5, fz, ct, back, true, [-fx], 0)
	_seat(g, 0.0, rx * 2.0 + 0.36, rz, ct - 0.02, back + 4.0, false, [-rx, 0.0, rx], 0)
	# the parcel shelf
	var P: Dictionary = spec.shelf
	var pzr: Array = P.z
	g.set_paint(COL_SHELF, CLS, 0.7)
	g.cbox_in(Basis.IDENTITY, Vector3(0.0, float(P.y), (float(pzr[0]) + float(pzr[1])) * 0.5 + off.z), Vector3(float(P.x) * 2.0, 0.02, float(pzr[1]) - float(pzr[0])), 0.006, 0.6)
	# sun visors and the rear view mirror under the roof's front edge
	var V: Dictionary = spec.get("visors", {})
	if not V.is_empty():
		var vy := float(V.y)
		var vz := float(V.z) + off.z
		g.set_paint(COL_SEAT, CLS, 0.8)
		for vx: float in [-0.3, 0.3]:
			g.cbox_in(Basis(Vector3.RIGHT, deg_to_rad(-12.0)), Vector3(vx, vy, vz), Vector3(0.38, 0.015, 0.16), 0.005, 0.6)
		g.set_paint(COL_WHEEL, CLS, 0.8)
		g.cbox_in(Basis(Vector3.RIGHT, deg_to_rad(-10.0)), Vector3(0.0, vy - 0.03, vz - 0.03), Vector3(0.22, 0.06, 0.03), 0.01, 0.6)


static func _traffic(g: Geo, spec: Dictionary, off: Vector3, wheel: Dictionary, fz: float, rz: float, fx: float, rx: float,
		ct: float, back: float) -> void:
	var fl: Dictionary = spec.floor
	var fzr: Array = fl.z
	g.set_paint(COL_FLOOR, CLS, 0.6)
	g.box(Vector3(-float(fl.x), float(fl.y) - 0.02, float(fzr[0]) + off.z), Vector3(float(fl.x), float(fl.y), float(fzr[1]) + off.z))
	var D: Dictionary = spec.dash
	g.set_paint(COL_DASH, CLS, 0.7)
	g.box(Vector3(-float(D.x), float(D.y[0]), float(D.z[0]) + off.z), Vector3(float(D.x), float(D.y[1]), float(D.z[1]) + off.z))
	_seat(g, fx, 0.5, fz, ct, back, false, [fx], 1)
	_seat(g, -fx, 0.5, fz, ct, back, false, [-fx], 1)
	_seat(g, 0.0, rx * 2.0 + 0.36, rz, ct - 0.02, back + 4.0, false, [-rx, 0.0, rx], 1)
	var n: Vector3 = wheel.n
	var up_w := (Vector3.UP - n * Vector3.UP.dot(n)).normalized()
	var x_w := up_w.cross(n).normalized()
	g.set_paint(COL_WHEEL, CLS, 0.8)
	var ring := []
	var us := []
	var vs := []
	for k in 6:
		var a := TAU * k / 6.0
		var d := up_w * cos(a) + x_w * sin(a)
		ring.append((wheel.c as Vector3) + d * float(wheel.r))
		us.append(d)
		vs.append(n)
	Sweep.sweep(g, ring, us, vs, Sweep.circle(0.02, 4), true)


## A door card on a door's inner side: the card (a slab `in_m` inside the skin) and an armrest. pts: the door's inner
## line (front and rear point at the card's mid height), side +1 right / -1 left.
static func card(g: Geo, a: Vector3, b: Vector3, ylo: float, yhi: float, side: float, lv: int) -> void:
	if lv >= 2:
		return
	var r := 0.0
	var mid := (a + b) * 0.5
	var len := absf(b.z - a.z)
	g.set_paint(COL_CARD, CLS, 0.75)
	g.cbox_in(Basis.IDENTITY, Vector3(mid.x - side * 0.012, (ylo + yhi) * 0.5, mid.z), Vector3(0.024, yhi - ylo, len), r, 0.6)
	if lv == 0:
		g.set_paint(COL_SEAT_DARK, CLS, 0.7)
		g.cbox_in(Basis.IDENTITY, Vector3(mid.x - side * 0.045, ylo + (yhi - ylo) * 0.52, mid.z + len * 0.08), Vector3(0.06, 0.04, len * 0.55), 0.0)
