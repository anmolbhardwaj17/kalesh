## The area dressing parts of the plot edge pass (P2-021, tools/plots/place_dress.ts): the Kartavya Path benches, the
## canal coping, vendor carts (ice cream, tea on a bicycle, balloons) and the green name boards. Same conventions as
## plot_kit.gd (which dispatches here): Geo.Sink material keys of the stand-in kit, every part faces -Z, origin on the
## ground. Pure geometry.
extends RefCounted

const Geo := preload("res://scenes/standin/geo.gd")
const WHEEL_SEG := 10
const Sweep := preload("res://world/plots/sweep.gd")
## The dust drift at a plinth's foot (P2-265): how far out its outer edge lies and how deep under the line's ground it
## ends there; its slope (0.17 over 0.18, about 43 degrees) stays far steeper than any ground across the line.
const DUST_OUT := 0.18
const DUST_DIP := 0.12


static func prop(s: Geo.Sink, k: String, v: float) -> void:
	match k:
		"bench":
			_bench(s, v)
		"cart_icecream":
			_cart_icecream(s, v)
		"cart_tea":
			_cart_tea(s, v)
		"balloon_seller":
			_balloons(s, v)
		"sign_green":
			_sign_green(s, v)
		"lamp_lantern":
			_lamp_lantern(s, v)


## The stone coping of a canal (P2-021, the Kartavya Path water channels): a red granite kerb 0.6 m wide, its outer
## face down into the water, its top 0.3 m over the ground, a darker drip band under the lip.
static func canal_edge(s: Geo.Sink, pts: PackedVector3Array) -> void:
	# red-pink granite as on the Central Vista canals (sheet C10, 2022-09-12; P2-021 verifier)
	var stone := Color("#a8695a")
	var prev := Vector3.INF
	var k := 0
	for p: Vector3 in _every(pts, 1.5):
		if prev != Vector3.INF:
			# every other stone a layer wider and taller: neighbours overlap 6 cm at the joint (P2-076)
			var o := 0.004 if k % 2 == 0 else 0.0
			_seg_box(s, "matte", stone, prev, p, 0.62 + 2.0 * o, -0.7, 0.3 + o, 0.06)
			# (its ends 1 cm past the top stone's: the two end faces never in one plane, P2-076)
			_seg_box(s, "matte", stone.darkened(0.25), prev, p, 0.66 + 2.0 * o, -0.75, -0.1 + o, 0.08)
			k += 1
		prev = p


## A stone bench of the Kartavya Path walks (P2-021, sheet C1 to C8): a red granite slab seat on two cream plinths,
## 1.8 m long, no back; it faces -Z (the lawn).
static func _bench(s: Geo.Sink, v: float) -> void:
	var plinth := Color("#d4c9b2")
	var seat := Color("#8f5b4b").lerp(Color("#9e6a58"), v)
	for x in [-0.9, 0.0, 0.9]:
		s.box("matte", plinth, Vector3(x, 0.2, 0), Vector3(0.32, 0.4, 0.46))
	s.box("matte", seat, Vector3(0, 0.45, 0), Vector3(2.4, 0.1, 0.56))
	s.box("matte", seat.darkened(0.15), Vector3(0, 0.39, 0), Vector3(2.36, 0.02, 0.52))


## A Kartavya Path lamp post (P2-021, sheet C1 to C8: black cast posts 6 to 8 m with a lantern head): a fluted black
## post on a square base, a collar, and a four-sided lantern with a pale glazed body and a black crown and finial.
static func _lamp_lantern(s: Geo.Sink, _v: float) -> void:
	var iron := Color("#1d1e20")
	s.box("metal", iron, Vector3(0, 0.35, 0), Vector3(0.42, 0.7, 0.42))
	s.cyl("metal", iron, Vector3(0, 0.85, 0), 0.16, 0.3, 10, 0.75)
	s.cyl("metal", iron, Vector3(0, 3.7, 0), 0.085, 5.4, 10, 0.75)
	s.cyl("metal", iron, Vector3(0, 6.45, 0), 0.13, 0.12, 10)
	s.cyl("metal", iron, Vector3(0, 6.62, 0), 0.2, 0.06, 4)
	s.cyl("satin", Color("#efe6cf"), Vector3(0, 6.95, 0), 0.19, 0.6, 4, 1.25)
	s.cyl("metal", iron, Vector3(0, 7.32, 0), 0.3, 0.16, 4, 0.55)
	s.rod("metal", iron, Vector3(0, 7.38, 0), Vector3(0, 7.62, 0), 0.025, 6)


## An ice cream tricycle cart (P2-021, layout [11]): an insulated white box with a coloured band (no brand), a handle
## bar, three wheels, a sun shade on a pole now and then.
static func _cart_icecream(s: Geo.Sink, v: float) -> void:
	var band: Color = [Color("#c62828"), Color("#1f4fa0"), Color("#e2711d")][clampi(int(v * 3.0), 0, 2)]
	s.box("paint", Color("#eeeeea"), Vector3(0, 0.95, 0.15), Vector3(1.0, 0.7, 0.7))
	s.box("paint", band, Vector3(0, 0.85, 0.15), Vector3(1.02, 0.18, 0.72))
	s.box("metal", Color("#9a9c9e"), Vector3(0, 1.31, 0.15), Vector3(1.04, 0.03, 0.74))
	s.box("metal", Color("#3a3a3a"), Vector3(0, 0.58, 0.1), Vector3(1.0, 0.04, 1.4))
	_wheel(s, Vector3(-0.48, 0.28, 0.4), 0.28, 0.05)
	_wheel(s, Vector3(0.48, 0.28, 0.4), 0.28, 0.05)
	_wheel(s, Vector3(0, 0.3, -0.7), 0.3, 0.05)
	s.rod("metal", Color("#2a2a2a"), Vector3(0, 0.3, -0.7), Vector3(0, 1.05, -0.62), 0.02, 6)
	s.rod("metal", Color("#2a2a2a"), Vector3(-0.28, 1.05, -0.62), Vector3(0.28, 1.05, -0.62), 0.016, 6)
	s.box("matte", Color("#1c1c1e"), Vector3(0, 0.9, -0.45), Vector3(0.22, 0.05, 0.28))
	if v > 0.4:
		s.rod("metal", Color("#cfcfcf"), Vector3(0.4, 1.3, 0.4), Vector3(0.4, 2.3, 0.4), 0.018, 6)
		s.dome("paint", band.lightened(0.25), Vector3(0.4, 2.15, 0.4), 0.85, 0.3, 10)


## Tea on a bicycle (P2-021, sheet "Typical clutter"): a black bicycle with a steel kettle and a crate of cups on its
## carrier, standing on its stand.
static func _cart_tea(s: Geo.Sink, v: float) -> void:
	var frame := Color("#1c1d20")
	_wheel(s, Vector3(0, 0.34, -0.55), 0.34, 0.035)
	_wheel(s, Vector3(0, 0.34, 0.55), 0.34, 0.035)
	s.rod("metal", frame, Vector3(0, 0.34, -0.55), Vector3(0, 0.95, -0.4), 0.018, 6)
	s.rod("metal", frame, Vector3(0, 0.95, -0.4), Vector3(0, 0.9, 0.2), 0.018, 6)
	s.rod("metal", frame, Vector3(0, 0.45, -0.05), Vector3(0, 0.9, 0.2), 0.018, 6)
	s.rod("metal", frame, Vector3(0, 0.45, -0.05), Vector3(0, 0.34, 0.55), 0.016, 6)
	s.rod("metal", frame, Vector3(-0.28, 1.0, -0.42), Vector3(0.28, 1.0, -0.42), 0.014, 6)
	s.box("metal", frame, Vector3(0, 0.82, 0.45), Vector3(0.36, 0.03, 0.5))
	s.cyl("metal", Color("#b9bcbf"), Vector3(0, 1.02, 0.4), 0.17, 0.36, 12, 0.8)
	s.rod("metal", Color("#b9bcbf"), Vector3(0, 1.1, 0.25), Vector3(0, 1.2, 0.12), 0.025, 6)
	s.box("matte", Color("#c49a5a").lerp(Color("#8a6a40"), v), Vector3(0, 0.95, 0.62), Vector3(0.3, 0.22, 0.2))
	s.box("matte", Color("#1c1c1e"), Vector3(0, 0.98, 0.0), Vector3(0.12, 0.05, 0.24))


## A balloon seller's pole (P2-021, layout [11]): a bamboo pole with a cluster of bright balloons tied at its top.
static func _balloons(s: Geo.Sink, v: float) -> void:
	s.rod("matte", Color("#b08a52"), Vector3.ZERO, Vector3(0, 2.1, 0), 0.025, 6)
	var cols := [Color("#e53935"), Color("#fdd835"), Color("#1e88e5"), Color("#43a047"), Color("#d81b60"), Color("#fb8c00"), Color("#8e24aa")]
	for k in 11:
		var a := float(k) * 2.4 + v * 6.0
		var r := 0.12 + 0.2 * float(k % 3)
		var c := Vector3(cos(a) * r, 2.25 + 0.16 * float(k % 4), sin(a) * r)
		s.ball("paint", cols[(k + int(v * 7.0)) % cols.size()], c, Vector3(0.15, 0.19, 0.15), 8)


## A Kartavya Path name board (P2-021, sheet C7 and C8): a green panel on two black posts, white lettering bands and
## an arrow strip (the four scripts are not drawn as text at this distance), facing -Z.
static func _sign_green(s: Geo.Sink, _v: float) -> void:
	for x in [-0.82, 0.82]:
		s.box("metal", Color("#1b1c1d"), Vector3(x, 1.25, 0), Vector3(0.12, 2.5, 0.12))
	s.box("paint", Color("#1f8a3a"), Vector3(0, 1.75, -0.02), Vector3(1.5, 1.3, 0.05))
	for k in 4:
		var w := 1.0 if k % 2 == 0 else 0.8
		s.box("paint", Color("#f4f4f0"), Vector3(0, 2.25 - float(k) * 0.24, -0.05), Vector3(w, 0.07, 0.01))
	s.box("paint", Color("#f4f4f0"), Vector3(-0.45, 1.27, -0.05), Vector3(0.3, 0.05, 0.01))
	s.box("paint", Color("#f4f4f0"), Vector3(0.45, 1.27, -0.05), Vector3(0.3, 0.05, 0.01))


## Points every `step` metres along the polyline (and its last point).
static func _every(pts: PackedVector3Array, step: float) -> Array:
	var out: Array = [pts[0]]
	var acc := 0.0
	var next := step
	for k in range(1, pts.size()):
		var a := pts[k - 1]
		var b := pts[k]
		var l := a.distance_to(b)
		while acc + l >= next:
			out.append(a.lerp(b, (next - acc) / maxf(l, 1e-6)))
			next += step
		acc += l
	if out[-1] != pts[pts.size() - 1]:
		out.append(pts[pts.size() - 1])
	return out


## The Lal Mandir railing's plinth and the top of its bars over the ground (m): the iron 1.3 m over the plinth.
const TEMPLE_PLINTH_H := 0.45
const TEMPLE_TOP_H := 1.75


## An iron railing on a red-painted masonry plinth (P2-275, golden street). `fort_fence`: the edge of the Lal Qila
## ground on Netaji Subhash Marg (Street View 06, October 2025), a brown iron bar fence about 1.9 m over a low red
## plinth, square iron posts every 2.7 m. `temple_railing`: the Jain Lal Mandir's front (Street View 02), a red iron
## railing on a knee-low red plinth, square iron posts every 3 m and red masonry piers at the ends of each run. `bars` is plot_kit.gd's Quads of the fence_bars
## shader (UV.x metres along, UV.y 0 to 1 up).
## P2-298 (critic: "flat red with block seams, no dust at its foot, bars plain with no finials"): the plinth is one
## swept piece along the whole line (sweep.gd: mitred, no box ends or steps), its faces darkening smoothly toward the
## foot where the splash and the damp rise, its tone wandering a little along it, a coping proud of it; road dust
## drifts against its foot on both sides; the bars run through the top rail to spear finials (fence.gdshader kind 0,
## rust at their feet); every post has a cap, a ball finial and a flange on the coping (the boxed rust runs under
## the posts read as seams in the plinth and are gone).
static func plinth_railing(s: Geo.Sink, bars: RefCounted, kind: String, pts: PackedVector3Array, v: float) -> void:
	var temple := kind == "temple_railing"
	var plinth := Color("#9c4530").lerp(Color("#8a3f2c"), v) if temple else Color("#8a4a3b").lerp(Color("#7e4436"), v)
	var cope := plinth.lightened(0.1).lerp(Color("#a89a8a"), 0.12)
	var iron := Color("#7a2f22") if temple else Color("#4a3426").lerp(Color("#55392a"), v)
	# (P2-773, Street View 02: the Lal Mandir's railing is red iron bars about 1.3 m over a knee-low red plinth, thick
	# square iron posts every 3 m, masonry piers only at the gate; the old 0.85 m plinth with a pier every 3 m read
	# as a brick wall) the plinth 0.45 m, the bars to 1.75 m
	var ph := TEMPLE_PLINTH_H if temple else 0.42
	var top := TEMPLE_TOP_H if temple else 1.95
	var hw := 0.17 if temple else 0.15
	# the plinth: up its left face, a small chamfer, across the top, down the right face; darker toward the foot
	var sec := PackedVector2Array([Vector2(-hw, -0.25), Vector2(-hw, 0.0), Vector2(-hw, 0.17), Vector2(-hw, ph - 0.02),
		Vector2(-hw + 0.02, ph), Vector2(hw - 0.02, ph), Vector2(hw, ph - 0.02), Vector2(hw, 0.17), Vector2(hw, 0.0), Vector2(hw, -0.25)])
	var mul := PackedFloat32Array([0.5, 0.62, 0.93, 1.0, 1.03, 1.03, 1.0, 0.93, 0.62, 0.5])
	# (P2-298 round 2: the painted render of the plots, "render": cut joints, pores, flaking to the cement)
	Sweep.sweep(s, "render", plinth, pts, sec, mul, true, 0.06)
	# the coping: 3 cm proud of the faces, a lighter worn red; along its middle, where the bars stand in it, a soft dark
	# line of the rust and dirt the rain washes off them and the water that sits there (it also grounds the bars: their
	# own shadow on the coping is off, fence.gdshader)
	var ch := hw + 0.03
	Sweep.sweep(s, "render", cope, pts, PackedVector2Array([Vector2(-ch, ph - 0.02), Vector2(-ch, ph + 0.05), Vector2(-ch + 0.02, ph + 0.07),
		Vector2(-0.05, ph + 0.07), Vector2(-0.012, ph + 0.07), Vector2(0.012, ph + 0.07), Vector2(0.05, ph + 0.07),
		Vector2(ch - 0.02, ph + 0.07), Vector2(ch, ph + 0.05), Vector2(ch, ph - 0.02)]),
		PackedFloat32Array([0.86, 1.0, 1.04, 0.97, 0.7, 0.7, 0.97, 1.04, 1.0, 0.86]), true, 0.05)
	# road dust against the foot, both sides: a drift banked against the plinth, 5 cm high at the face, meeting the
	# ground about 10 cm out. P2-265: it dips into the ground steeply (about 40 degrees). The ground rises or falls a few
	# cm a metre across the line and the drift cannot see it, so the old long low slope (30 cm out, 5 cm under) met the
	# ground at about 15 degrees in a band where both lay within 2 mm along the whole fence: the flicker scan read 141
	# px of it at the auto stand (cov_pd01_stand). A steep dip leaves that band under a pixel.
	var dust := Color("#8c7f6b")
	Sweep.sweep(s, "matte", dust, pts, PackedVector2Array([Vector2(-hw - DUST_OUT, -DUST_DIP), Vector2(-hw + 0.004, 0.05)]), PackedFloat32Array([1.04, 0.92]), false, 0.08)
	Sweep.sweep(s, "matte", dust, pts, PackedVector2Array([Vector2(hw - 0.004, 0.05), Vector2(hw + DUST_OUT, -DUST_DIP)]), PackedFloat32Array([0.92, 1.04]), false, 0.08)
	var acc := 0.0
	for k in range(1, pts.size()):
		var a := pts[k - 1]
		var b := pts[k]
		# the bars from the coping to their spear tips, 16 cm over the top rail
		_bar_panel(bars, a, b, ph + 0.07, top + 0.16, acc, iron)
		acc += Vector2(b.x - a.x, b.z - a.z).length()
	# the top rail, one swept bar under the tips
	Sweep.sweep(s, "metal", iron, pts, PackedVector2Array([Vector2(-0.025, top - 0.08), Vector2(-0.025, top - 0.03), Vector2(0.025, top - 0.03),
		Vector2(0.025, top - 0.08), Vector2(-0.025, top - 0.08)]), PackedFloat32Array([1.0, 1.0, 1.0, 1.0, 1.0]), true, 0.04)
	var every := 3.0 if temple else 2.7
	var ends := [pts[0], pts[pts.size() - 1]]
	for p: Vector3 in _every(pts, every):
		var yaw := _yaw_at(pts, p)
		if temple and (p.is_equal_approx(ends[0]) or p.is_equal_approx(ends[1])):
			# a red masonry pier at each end of a run (the gate's jambs and the corners) with a lighter cap
			s.box("matte", plinth.lightened(0.05), p + Vector3(0, (top + 0.3) * 0.5 - 0.1, 0), Vector3(0.45, top + 0.3, 0.45), yaw)
			s.box("matte", cope, p + Vector3(0, top + 0.25, 0), Vector3(0.53, 0.1, 0.53), yaw)
		elif temple:
			# a thick square iron post in the railing's red, a flat cap over the bars' tips
			s.box("metal", iron.darkened(0.06), p + Vector3(0, (ph + top) * 0.5 + 0.1, 0), Vector3(0.11, top - ph + 0.2, 0.11), yaw)
			s.box("metal", iron.darkened(0.12), p + Vector3(0, top + 0.215, 0), Vector3(0.14, 0.03, 0.14), yaw)
			s.box("metal", iron.darkened(0.2), p + Vector3(0, ph + 0.08, 0), Vector3(0.15, 0.02, 0.15), yaw)
		else:
			s.box("metal", iron.darkened(0.1), p + Vector3(0, (ph + top) * 0.5 + 0.05, 0), Vector3(0.08, top - ph + 0.1, 0.08), yaw)
			# its cap and ball finial over the bars' tips, and a flange on the coping
			s.box("metal", iron.darkened(0.15), p + Vector3(0, top + 0.12, 0), Vector3(0.11, 0.03, 0.11), yaw)
			s.ball("metal", iron.darkened(0.05), p + Vector3(0, top + 0.19, 0), Vector3(0.045, 0.055, 0.045), 8)
			s.box("metal", iron.darkened(0.2), p + Vector3(0, ph + 0.08, 0), Vector3(0.13, 0.02, 0.13), yaw)
			# (P2-298 round 2, the critic: "the rail has no brackets or welds") the clamp where the top rail meets the
			# post, and the bottom rail's welded lug
			s.box("metal", iron.darkened(0.12), p + Vector3(0, top - 0.055, 0), Vector3(0.12, 0.08, 0.075), yaw)
			s.box("metal", iron.darkened(0.12), p + Vector3(0, ph + 0.07 + (top + 0.16 - ph - 0.07) * 0.08, 0), Vector3(0.11, 0.06, 0.07), yaw)


## The yaw of the polyline's piece nearest a point (as _seg_box turns its boxes: x along the line).
static func _yaw_at(pts: PackedVector3Array, p: Vector3) -> float:
	var best := INF
	var yaw := 0.0
	for k in range(1, pts.size()):
		var a := Vector2(pts[k - 1].x, pts[k - 1].z)
		var b := Vector2(pts[k].x, pts[k].z)
		var d := Geometry2D.get_closest_point_to_segment(Vector2(p.x, p.z), a, b).distance_to(Vector2(p.x, p.z))
		if d < best and a.distance_to(b) > 0.01:
			best = d
			yaw = atan2(-(b.y - a.y), b.x - a.x)
	return yaw


## A see-through bar panel from a to b, h0 to h1 over each end's ground (as plot_kit.gd _panel).
static func _bar_panel(q: RefCounted, a: Vector3, b: Vector3, h0: float, h1: float, s0: float, col: Color) -> void:
	var l := Vector2(b.x - a.x, b.z - a.z).length()
	q.call("quad", a + Vector3(0, h0, 0), b + Vector3(0, h0, 0), b + Vector3(0, h1, 0), a + Vector3(0, h1, 0),
		Vector2(s0, 0), Vector2(s0 + l, 0), Vector2(s0 + l, 1), Vector2(s0, 1), col)


## A box from a to b (thickness th, from y0 to y1 over the lower end's ground), as plot_kit.gd _seg_box.
static func _seg_box(s: Geo.Sink, mat: String, col: Color, a: Vector3, b: Vector3, th: float, y0: float, y1: float, extra := 0.0) -> void:
	var d := Vector2(b.x - a.x, b.z - a.z)
	var l := d.length()
	if l < 0.02:
		return
	var base := minf(a.y, b.y)
	var top := maxf(a.y, b.y)
	var mid := (a + b) * 0.5
	var h := (top - base) + y1 - y0
	# a box that starts under the ground has no bottom (P2-076)
	s.box(mat, col, Vector3(mid.x, base + y0 + h * 0.5, mid.z), Vector3(l + extra, h, th), atan2(-d.y, d.x), y0 < 0.0)


static func _wheel(s: Geo.Sink, c: Vector3, r: float, w: float) -> void:
	var b := Basis(Vector3.BACK, PI * 0.5)
	s.put("satin", Geo.unit_cyl(WHEEL_SEG), Transform3D(b * Basis.from_scale(Vector3(r, w, r)), c), Color("#1b1b1b"))
	s.put("metal", Geo.unit_cyl(8), Transform3D(b * Basis.from_scale(Vector3(r * 0.55, w + 0.02, r * 0.55)), c), Color("#8e9396"))


## True when a point lies within `d` (on the ground plane) of any of `pts`.
static func near_any(pts: PackedVector3Array, p: Vector3, d: float) -> bool:
	for q in pts:
		if Vector2(q.x - p.x, q.z - p.z).length() < d:
			return true
	return false
