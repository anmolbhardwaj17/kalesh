## The small add-on parts (P2-334, harness/design/VEHICLE_PLATFORM.md section 8 step 6), each from data so any body can
## use them, placed on a built skin by fit_trim.gd: a door mirror on its stalk (the fold pivot at the stalk's foot), a
## door handle, a wiper (arm and blade), cladding (an arch flare swept round its arch, a strip along a door, a
## footstep under a sill) and a roof rail. Every shape is a closed solid (sweep.gd, pack_geo.gd cbox), so no edge is
## loose. Each answers its level 0 builder; fit_trim.gd builds the lower levels again with fewer points.
## Frames: `o` the mount point on the skin, `out` the skin's outward normal there (flattened), y up. Units: metres.
## No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")
const Sweep := preload("res://vehicles/platform/body/parts/sweep.gd")

const COL_TRIM := Color(0.07, 0.07, 0.075)
const COL_GLASS := Color(0.55, 0.6, 0.65)
const COL_RUBBER := Color(0.03, 0.03, 0.033)
## Cladding sinks this far under the skin it sits on.
const SINK := 0.003


## A door mirror: the stalk from its foot on the skin out to the housing, the housing (a rounded box, paint), the
## mirror glass in its back face (metal), lv 0 player, 1 traffic (a box and a stalk), 2 and 3 one box.
## Answers {pivot, axis (folds the head back), centre}.
static func mirror(g: Geo, o: Vector3, out: Vector3, lv: int, paint: Color) -> Dictionary:
	var ox := Vector3(out.x, 0.0, out.z).normalized()
	var back := Vector3(0.0, 0.0, 1.0)
	back = (back - ox * back.dot(ox)).normalized()
	var up := Vector3.UP
	var reach := 0.2
	var hc := o + ox * 0.13 + up * 0.06 + back * 0.03
	if lv >= 2:
		g.set_paint(paint, 0, 1.0)
		g.obox(hc, Vector3(0.16, 0.1, 0.07), Basis(ox, up, back))
		return _mirror_mount(o, ox)
	# the stalk
	g.set_paint(COL_TRIM, 1, 0.7)
	var stalk := [o - ox * 0.004, o + ox * 0.03 + up * 0.02, o + ox * 0.06 + up * 0.045]
	var sec := Sweep.rrect(0.022, 0.03, 0.008, 1 if lv == 0 else 0)
	var us := [back, back, back]
	var vs := [up, up, up]
	Sweep.sweep(g, stalk, us, vs, sec)
	# the housing: a rounded section (up by back) swept out along ox, tapering to its tip
	g.set_paint(paint, 0, 1.0)
	var n := 3 if lv == 0 else 2
	var hp := []
	var hu := []
	var hv := []
	for i in n + 1:
		var f := float(i) / n
		hp.append(hc + ox * lerpf(-0.08, reach * 0.42, f))
		hu.append(up)
		hv.append(back)
	var hs := Sweep.rrect(0.1, 0.075, 0.03, 2 if lv == 0 else 1)
	Sweep.sweep(g, hp, hu, hv, hs)
	if lv == 0:
		# the mirror glass in the back face, set in a dark rim
		g.set_paint(COL_RUBBER, 2, 0.6)
		var gc := hc + back * 0.0365 + ox * 0.006
		g.cbox_in(Basis(ox, up, back), gc, Vector3(0.152, 0.086, 0.004), 0.002)
		g.set_paint(COL_GLASS, 3, 1.0)
		g.cbox_in(Basis(ox, up, back), gc + back * 0.0022, Vector3(0.144, 0.078, 0.002), 0.0008)
	return _mirror_mount(o, ox)


static func _mirror_mount(o: Vector3, ox: Vector3) -> Dictionary:
	# fold back: the head's outward end turns toward the rear (+z) about the vertical through the foot
	var axis := Vector3.UP if ox.x < 0.0 else Vector3.DOWN
	return {"pivot": o, "axis": axis}


## A pull handle: a dark scoop plate on the skin and a bar bowed out over it on two posts, along the body (z).
static func handle(g: Geo, o: Vector3, out: Vector3, lv: int, paint: Color) -> Vector3:
	# the skin's own normal (the door leans in above its shoulder): the scoop lies parallel to the skin
	var ox := out.normalized()
	var along := Vector3.BACK
	along = (along - ox * along.dot(ox)).normalized()
	var upv := along.cross(ox).normalized()
	if upv.y < 0.0:
		upv = -upv
	if lv >= 1:
		g.set_paint(paint, 0, 0.9)
		g.obox(o + ox * 0.006, Vector3(0.012, 0.03, 0.12), Basis(ox, upv, along))
		return o + ox * 0.012
	g.set_paint(COL_TRIM, 2, 0.4)
	g.cbox_in(Basis(ox, upv, along), o + ox * 0.0005, Vector3(0.007, 0.04, 0.13), 0.0)
	g.set_paint(paint, 0, 0.95)
	var pts := []
	var us := []
	var vs := []
	for i in 5:
		var f := float(i) / 4.0
		var bow := sin(f * PI)
		pts.append(o + along * lerpf(-0.06, 0.06, f) + ox * (0.013 + 0.005 * bow))
		us.append(upv)
		vs.append(ox)
	Sweep.sweep(g, pts, us, vs, Sweep.rrect(0.024, 0.012, 0.005, 1))
	for e: float in [-0.052, 0.052]:
		g.cbox_in(Basis(ox, upv, along), o + along * e + ox * 0.0075, Vector3(0.009, 0.014, 0.012), 0.0)
	return o + ox * 0.018


## A wiper lying on the screen: its pivot cap on the scuttle, the arm up the glass to the blade's middle, the blade
## along the glass. pts: the blade's line on the glass (outer end first), n: the glass normal there.
static func wiper(g: Geo, pivot: Vector3, blade: Array, n: Vector3, lv: int) -> void:
	g.set_paint(COL_TRIM, 1, 0.7)
	var mid: Vector3 = ((blade[0] as Vector3) + (blade[blade.size() - 1] as Vector3)) * 0.5
	if lv >= 1:
		var d: Vector3 = (blade[blade.size() - 1] as Vector3) - (blade[0] as Vector3)
		g.obox(mid + n * 0.01, Vector3(d.length(), 0.012, 0.01), Basis(d.normalized(), n.cross(d.normalized()).normalized(), n).orthonormalized())
		return
	g.cbox_in(Basis(Vector3.RIGHT, n.cross(Vector3.RIGHT).normalized(), n), pivot + n * 0.013, Vector3(0.035, 0.035, 0.016), 0.0)
	var arm := [pivot + n * 0.014, pivot.lerp(mid, 0.5) + n * 0.02, mid + n * 0.016]
	var ad := ((arm[2] as Vector3) - (arm[0] as Vector3)).normalized()
	var side := n.cross(ad).normalized()
	Sweep.sweep(g, arm, [n, n, n], [side, side, side], Sweep.rrect(0.008, 0.012, 0.002, 1))
	var t: Vector3 = ((blade[blade.size() - 1] as Vector3) - (blade[0] as Vector3)).normalized()
	var bs := n.cross(t).normalized()
	var bp := []
	var bu := []
	var bv := []
	for p: Vector3 in blade:
		bp.append(p + n * 0.008)
		bu.append(n)
		bv.append(bs)
	Sweep.sweep(g, bp, bu, bv, Sweep.rrect(0.01, 0.014, 0.003, 1))


## Cladding swept along a line on the skin: pts on the skin, us across the band (in the skin's plane), vs its normals.
## w across, t proud (the section from t below the skin to t over it, rounded).
static func clad(g: Geo, pts: Array, us: Array, vs: Array, w: float, t: float, lv: int, col: Color) -> void:
	g.set_paint(col, 9, 0.85)
	# from SINK under the skin to t over it, its edges near square, so it meets the skin at a steep angle (no strip
	# where the two lie within a millimetre and flicker)
	var h := t + SINK
	var sec := Sweep.rrect(w, h, minf(0.0015, h * 0.3), 0)
	var off := []
	for i in pts.size():
		off.append((pts[i] as Vector3) + (vs[i] as Vector3) * ((t - SINK) * 0.5))
	Sweep.sweep(g, off, us, vs, sec)


## A roof rail along pts (the roof's top under it, front to rear): a bar `lift` over the roof on a foot at each end.
static func rail(g: Geo, pts: Array, lv: int) -> void:
	g.set_paint(Color(0.12, 0.12, 0.13), 3 if lv == 0 else 1, 0.85)
	var n := pts.size()
	var bar := []
	var us := []
	var vs := []
	for i in n:
		var p: Vector3 = pts[i]
		var t: Vector3 = ((pts[mini(i + 1, n - 1)] as Vector3) - (pts[maxi(i - 1, 0)] as Vector3)).normalized()
		var up := Vector3.UP - t * Vector3.UP.dot(t)
		var f := float(i) / maxf(n - 1, 1)
		var lift := 0.045 * smoothstep(0.0, 0.12, f) * smoothstep(1.0, 0.88, f) + 0.012
		bar.append(p + up.normalized() * lift)
		us.append(Vector3.RIGHT)
		vs.append(up.normalized())
	Sweep.sweep(g, bar, us, vs, Sweep.rrect(0.026, 0.02, 0.008, 1 if lv == 0 else 0))
	for e in [0, n - 1]:
		var p: Vector3 = pts[e]
		g.cbox_in(Basis.IDENTITY, p + Vector3.UP * 0.012, Vector3(0.034, 0.028, 0.1), 0.0)
