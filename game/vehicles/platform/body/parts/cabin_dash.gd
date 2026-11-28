## The dashboard and the steering wheel of the interior tub past the blockout (P2-680, from the cockpit view of the
## Rangeela: flat grey slabs for the dash and a square hub on three bars). interior.gd's level 0 calls these:
## - dash(g, spec, off, wheel, fz): the lower fascia; the padded top, a roll swept across the width, its seam along the
##   rear edge with a row of stitches each side (cut quads 4 mm proud, the thread a muted warm grey); the binnacle, a
##   hood swept over the driver's dials, under it the gauge face with two ringed dials (ticks and needles) and the
##   centre display; four vents (the outer two at the ends, two upright ones beside the centre screen), each a satin
##   surround, a black throat and vanes; the centre screen in its bezel, the stack with two knobs, the console and the
##   glovebox's shut line.
## - wheel(g, wheel, sides): the rim (`sides` points), the airbag hub with a plain boss (no maker's mark), left and
##   right spokes carrying switch pads, a twin lower spoke, the column shroud and the two stalks.
## Pack space: x right, y up, z back (the driver looks along -z); the driver sits on the side of wheel.c.x. Class 4
## (interior, back faces not drawn) for all but the satin trim (class 3, metal). Every piece a closed solid or a quad
## facing the cabin. Units: metres. No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")
const Sweep := preload("res://vehicles/platform/body/parts/sweep.gd")

const CLS := 4
const CLS_METAL := 3
## Single faced marks (the seam, stitches, ticks, needles, shut line): class 2, dark trim, whose open edges
## body_pack_check does not count.
const CLS_DARK := 2
const COL_DASH := Color(0.13, 0.13, 0.14)
## The leather top a shade darker than the fascia, the thread a muted warm grey (a contrast stitch, never white).
const COL_PAD := Color(0.095, 0.09, 0.088)
const COL_STITCH := Color(0.56, 0.51, 0.43)
const COL_SEAM := Color(0.035, 0.035, 0.035)
const COL_TRIM := Color(0.42, 0.42, 0.43)
const COL_BLACK := Color(0.03, 0.03, 0.033)
const COL_FACE := Color(0.07, 0.075, 0.085)
## The dials' rings: bright satin plastic (class 4, so the cabin light reads them in the hood's shade).
const COL_RING := Color(0.6, 0.6, 0.6)
const COL_TICK := Color(0.86, 0.86, 0.84)
const COL_NEEDLE := Color(0.78, 0.34, 0.12)
const COL_WHEEL := Color(0.05, 0.05, 0.055)
const COL_SWITCH := Color(0.11, 0.11, 0.115)
## The stitches: dash length and pitch along the seam (m), the rows' distance either side of it.
const STITCH_LEN := 0.012
const STITCH_PITCH := 0.03
const STITCH_OFF := 0.008
const PROUD := 0.004


## The dashboard. fz: the driver's hip z (the console runs back to it). full: the stitches, the dials' rings, ticks and
## needles, the vents' vanes and the stack's knobs too (a code body keeps the car's 28,300 triangles without them).
static func dash(g: Geo, spec: Dictionary, off: Vector3, wheel: Dictionary, fz: float, full := true) -> void:
	var fl: Dictionary = spec.floor
	var fy := float(fl.y)
	var D: Dictionary = spec.dash
	var dz: Array = D.z
	var dy: Array = D.y
	var dx := float(D.x)
	var z0 := float(dz[0]) + off.z
	var z1 := float(dz[1]) + off.z
	var y0 := float(dy[0])
	var y1 := float(dy[1])
	var wc: Vector3 = wheel.c
	var side := 1.0 if wc.x >= 0.0 else -1.0
	# the lower fascia, its top under the pad
	var pad_h := 0.075
	g.set_paint(COL_DASH, CLS, 0.75)
	var top := y1 - pad_h * 0.6
	g.cbox_in(Basis.IDENTITY, Vector3(0.0, (y0 + top) * 0.5, (z0 + z1) * 0.5), Vector3(dx * 2.0, top - y0, z1 - z0), 0.03, 2.0)
	# the padded top: a roll across the width, bowed a little forward at the middle, a soft round at the rear edge
	g.set_paint(COL_PAD, CLS, 0.8)
	var depth := z1 - z0 + 0.03
	var sec := Sweep.rrect(depth, pad_h, 0.03, 2 if full else 1)
	var path := []
	var us := []
	var vs := []
	var n := 6
	for i in n + 1:
		var x := lerpf(-dx + 0.02, dx - 0.02, float(i) / n)
		var bow := 0.012 * (1.0 - pow(x / dx, 2.0))
		path.append(Vector3(x, y1 - pad_h * 0.5, (z0 + z1) * 0.5 + 0.015 - bow))
		us.append(Vector3.BACK)
		vs.append(Vector3.UP)
	Sweep.sweep(g, path, us, vs, sec)
	# the seam along the top's rear edge and a row of stitches either side of it, 4 mm proud of the leather
	var ztop := (z0 + z1) * 0.5 + 0.015 + depth * 0.5 - 0.05
	var ys := y1 + PROUD
	g.set_paint(COL_SEAM, CLS_DARK, 0.6)
	_strip(g, -dx + 0.06, dx - 0.06, ys, ztop, 0.004)
	g.set_paint(COL_STITCH, CLS, 0.9)
	var x := -dx + 0.07
	while full and x + STITCH_LEN < dx - 0.07:
		for s: float in [-STITCH_OFF, STITCH_OFF]:
			_strip(g, x, x + STITCH_LEN, ys + 0.0005, ztop + s, 0.003)
		x += STITCH_PITCH
	# the binnacle: a hood over the dials, on the pad behind the wheel
	_binnacle(g, Vector3(wc.x, y1, z1 - 0.06), full)
	# the vents on the fascia's rear face: the outer two at the ends, two upright ones beside the centre screen
	var vy := top - 0.075
	for s: float in [-1.0, 1.0]:
		_vent(g, Vector3(s * (dx - 0.1), vy, z1), Vector2(0.13, 0.06), false, full)
		_vent(g, Vector3(s * 0.135, vy - 0.01, z1), Vector2(0.045, 0.1), true, full)
	# the centre screen in its bezel, tipped back toward the seats
	var tip := Basis(Vector3.RIGHT, deg_to_rad(-8.0))
	g.set_paint(COL_DASH, CLS, 0.7)
	g.cbox_in(tip, Vector3(0.0, vy - 0.01, z1 + 0.01), Vector3(0.23, 0.135, 0.02), 0.006, 0.5)
	g.set_paint(COL_BLACK, CLS, 0.9)
	g.cbox_in(tip, Vector3(0.0, vy - 0.008, z1 + 0.018), Vector3(0.205, 0.11, 0.008), 0.0)
	# the stack under it with two knobs and the hazard switch, then the console back to the seats
	g.set_paint(COL_DASH, CLS, 0.7)
	var stack := Basis(Vector3.RIGHT, deg_to_rad(-15.0))
	var sy := (fy + y0) * 0.5 + 0.05
	g.cbox_in(stack, Vector3(0.0, sy, z1 + 0.07), Vector3(0.26, y0 - fy + 0.02, 0.16), 0.02, 2.0)
	g.cbox_in(Basis.IDENTITY, Vector3(0.0, fy + 0.17, (z1 + fz) * 0.5 + 0.2), Vector3(0.22, 0.08, fz - z1), 0.02, 2.0)
	var sn := stack * Vector3.BACK
	var face := Vector3(0.0, sy + 0.04, z1 + 0.07) + sn * 0.082
	g.set_paint(COL_TRIM, CLS_METAL, 0.8)
	for kx: float in ([-0.065, 0.065] if full else []):
		var c := face + Vector3(kx, 0.0, 0.0)
		Sweep.sweep(g, [c, c + sn * 0.022], [Vector3.RIGHT, Vector3.RIGHT], [stack * Vector3.UP, stack * Vector3.UP], Sweep.circle(0.019, 10))
	g.set_paint(COL_SWITCH, CLS, 0.8)
	g.cbox_in(stack, face + sn * 0.004, Vector3(0.04, 0.022, 0.012), 0.0)
	# the glovebox's shut line on the passenger's side of the fascia
	g.set_paint(COL_SEAM, CLS_DARK, 0.5)
	var gx := -side * (dx * 0.5 + 0.04)
	g.quad(Vector3(gx - 0.2, top - 0.14, z1 + PROUD), Vector3(gx + 0.2, top - 0.14, z1 + PROUD),
		Vector3(gx + 0.2, top - 0.145, z1 + PROUD), Vector3(gx - 0.2, top - 0.145, z1 + PROUD), Vector3.BACK)


## A flat strip at height y facing up, from x0 to x1 across the car, `w` deep about z (a seam or a stitch).
static func _strip(g: Geo, x0: float, x1: float, y: float, z: float, w: float) -> void:
	g.quad(Vector3(x0, y, z - w * 0.5), Vector3(x1, y, z - w * 0.5), Vector3(x1, y, z + w * 0.5), Vector3(x0, y, z + w * 0.5), Vector3.UP)


## The binnacle at `at` (its foot's centre on the pad top): the hood, a half round of a thick rounded section; the gauge
## face inside it facing the driver's eye; two dials (a satin ring, ticks, a needle) and the display between them.
static func _binnacle(g: Geo, at: Vector3, full: bool) -> void:
	var hw := 0.17
	var hh := 0.085
	var zc := at.z - 0.02
	var path := []
	var us := []
	var vs := []
	var k := 8
	for i in k + 1:
		var a := PI * float(i) / k
		var r := Vector3(cos(a) * hw, sin(a) * hh, 0.0)
		path.append(Vector3(at.x, at.y - 0.012, zc) + r)
		us.append(Vector3.BACK)
		vs.append(Vector3(cos(a) * hh, sin(a) * hw, 0.0).normalized())
	g.set_paint(COL_PAD, CLS, 0.75)
	Sweep.sweep(g, path, us, vs, Sweep.rrect(0.17, 0.03, 0.012, 1))
	# the gauge face, tipped toward the driver (normal up and back), set into the hood
	var nf := Vector3(0.0, 0.25, 1.0).normalized()
	var up := nf.cross(Vector3.RIGHT).normalized()
	var b := Basis(Vector3.RIGHT, up, nf)
	var fc := Vector3(at.x, at.y + hh * 0.45, zc - 0.03)
	g.set_paint(COL_FACE, CLS, 0.5)
	g.cbox_in(b, fc, Vector3(hw * 2.0 - 0.03, hh + 0.02, 0.01), 0.0)
	var fz := fc + nf * 0.005
	for s: float in [-1.0, 1.0]:
		var dc := fz + Vector3.RIGHT * s * 0.078
		if not full:
			continue
		var ring := []
		var rus := []
		var rvs := []
		for i in 16:
			var a := TAU * i / 16.0
			var d := up * cos(a) + Vector3.RIGHT * sin(a)
			ring.append(dc + d * 0.04)
			rus.append(d)
			rvs.append(nf)
		g.set_paint(COL_RING, CLS, 0.9)
		Sweep.sweep(g, ring, rus, rvs, Sweep.circle(0.0035, 3), true)
		# the ticks round the lower three quarters and the needle at rest
		g.set_paint(COL_TICK, CLS_DARK, 0.9)
		for i in 9:
			var a := deg_to_rad(-135.0 + 270.0 * i / 8.0)
			var d := up * cos(a) + Vector3.RIGHT * sin(a)
			var t := d.cross(nf).normalized()
			var p0 := dc + d * 0.03 + nf * 0.001
			var p1 := dc + d * 0.036 + nf * 0.001
			g.quad(p0 - t * 0.0015, p1 - t * 0.0015, p1 + t * 0.0015, p0 + t * 0.0015, nf)
		g.set_paint(COL_NEEDLE, CLS_DARK, 0.9)
		var na := deg_to_rad(-120.0)
		var nd := up * cos(na) + Vector3.RIGHT * sin(na)
		var nt := nd.cross(nf).normalized()
		var q0 := dc + nf * 0.002
		var q1 := dc + nd * 0.033 + nf * 0.002
		g.quad(q0 - nt * 0.002, q1 - nt * 0.0008, q1 + nt * 0.0008, q0 + nt * 0.002, nf)
	# the display between the dials
	g.set_paint(COL_BLACK, CLS, 0.9)
	g.cbox_in(b, fz + nf * 0.002, Vector3(0.05, 0.06, 0.004), 0.0)


## A vent on the fascia's rear face centred at c (z the face's): size (w, h), its vanes upright when `upright`.
static func _vent(g: Geo, c: Vector3, size: Vector2, upright: bool, full: bool) -> void:
	var w := size.x
	var h := size.y
	# the black throat, a little proud of the face
	g.set_paint(COL_BLACK, CLS, 0.4)
	g.box(Vector3(c.x - w * 0.5, c.y - h * 0.5, c.z - 0.002), Vector3(c.x + w * 0.5, c.y + h * 0.5, c.z + 0.006))
	# the satin surround, four bars round the throat (the full cabin)
	if not full:
		return
	g.set_paint(COL_TRIM, CLS_METAL, 0.7)
	var t := 0.007
	g.box(Vector3(c.x - w * 0.5 - t, c.y + h * 0.5, c.z - 0.002), Vector3(c.x + w * 0.5 + t, c.y + h * 0.5 + t, c.z + 0.014))
	g.box(Vector3(c.x - w * 0.5 - t, c.y - h * 0.5 - t, c.z - 0.002), Vector3(c.x + w * 0.5 + t, c.y - h * 0.5, c.z + 0.014))
	g.box(Vector3(c.x - w * 0.5 - t, c.y - h * 0.5, c.z - 0.002), Vector3(c.x - w * 0.5, c.y + h * 0.5, c.z + 0.014))
	g.box(Vector3(c.x + w * 0.5, c.y - h * 0.5, c.z - 0.002), Vector3(c.x + w * 0.5 + t, c.y + h * 0.5, c.z + 0.014))
	# the vanes, dark, across the throat
	g.set_paint(COL_SWITCH, CLS, 0.6)
	var nv := 2
	for i in nv:
		var f := (i + 1.0) / (nv + 1.0)
		if upright:
			var vx := c.x - w * 0.5 + w * f
			g.box(Vector3(vx - 0.0015, c.y - h * 0.5, c.z + 0.004), Vector3(vx + 0.0015, c.y + h * 0.5, c.z + 0.012))
		else:
			var vy := c.y - h * 0.5 + h * f
			g.box(Vector3(c.x - w * 0.5, vy - 0.0015, c.z + 0.004), Vector3(c.x + w * 0.5, vy + 0.0015, c.z + 0.012))


## The rim section's crease (degrees): over the hexagon's 60, so its six faces shade as one round tube.
const RIM_CREASE := 65.0


## The steering wheel on its column: rim, hub, spokes with switch pads, column shroud and stalks. tube: the rim's
## section radius (seat_pose.gd puts the hands on it).
static func wheel(g: Geo, wheel: Dictionary, sides: int, full := true) -> void:
	var wc: Vector3 = wheel.c
	var n: Vector3 = wheel.n
	var R := float(wheel.r)
	var tube := float(wheel.tube)
	var up_w := (Vector3.UP - n * Vector3.UP.dot(n)).normalized()
	var x_w := up_w.cross(n).normalized()
	g.set_paint(COL_WHEEL, CLS, 0.8)
	var ring := []
	var us := []
	var vs := []
	for k in sides:
		var a := TAU * k / float(sides)
		var d := up_w * cos(a) + x_w * sin(a)
		ring.append(wc + d * R)
		us.append(d)
		vs.append(n)
	# the rim's section: six points with smooth normals (crease 65 over the hexagon's 60 degree corners), so the rim
	# reads round in the cockpit view, not as six flat bands (P2-693)
	Sweep.sweep(g, ring, us, vs, Sweep.circle(tube, 6), true, RIM_CREASE)
	var wb := Basis(x_w, up_w, n)
	# the hub: the airbag pad, its plain boss
	g.cbox_in(wb, wc - n * 0.02 - up_w * 0.006, Vector3(0.15, 0.115, 0.045), 0.026, 2.0)
	g.set_paint(COL_SWITCH, CLS, 0.8)
	g.cbox_in(wb, wc + n * 0.004 + up_w * 0.006, Vector3(0.042, 0.026, 0.006), 0.0)
	# the side spokes, broad, from the hub to the rim; a switch pad on each with three buttons
	for s: float in [-1.0, 1.0]:
		var d := x_w * s
		g.set_paint(COL_WHEEL, CLS, 0.8)
		var sp := [wc + d * 0.06 - n * 0.025 - up_w * 0.008, wc + d * (R - tube * 0.6) - n * 0.004 - up_w * 0.008]
		Sweep.sweep(g, sp, [up_w, up_w], [n, n], Sweep.rrect(0.05, 0.016, 0.006, 1))
		var pc := wc + d * 0.1 - n * 0.008 - up_w * 0.006
		if not full:
			continue
		g.set_paint(COL_SWITCH, CLS, 0.8)
		g.cbox_in(wb, pc, Vector3(0.055, 0.04, 0.01), 0.0)
		g.set_paint(COL_TRIM, CLS_METAL, 0.7)
		for b: float in ([-0.012, 0.0, 0.012] if full else []):
			g.cbox_in(wb, pc + n * 0.006 + up_w * b, Vector3(0.02, 0.007, 0.004), 0.0)
	# the twin lower spoke
	g.set_paint(COL_WHEEL, CLS, 0.8)
	for s: float in ([-1.0, 1.0] if full else []):
		var a := PI + s * 0.32
		var d := up_w * cos(a) + x_w * sin(a)
		var sp := [wc + d * 0.05 - n * 0.025, wc + d * (R - tube * 0.6) - n * 0.004]
		var t := d.cross(n).normalized()
		Sweep.sweep(g, sp, [t, t], [n, n], Sweep.rrect(0.022, 0.014, 0.005, 1))
	# the column shroud to the dash and the two stalks out of it
	g.set_paint(COL_DASH, CLS, 0.6)
	g.cbox_in(wb, wc - n * 0.16 - up_w * 0.01, Vector3(0.09, 0.075, 0.2), 0.02, 2.0)
	g.set_paint(COL_WHEEL, CLS, 0.7)
	for s: float in ([-1.0, 1.0] if full else []):
		var root := wc - n * 0.085 + x_w * s * 0.045
		var tip := root + x_w * s * 0.11 - up_w * 0.012
		Sweep.sweep(g, [root, tip], [up_w, up_w], [n, n], Sweep.circle(0.006, 5))
		g.cbox_in(wb, tip + x_w * s * 0.015, Vector3(0.03, 0.014, 0.014), 0.0)
