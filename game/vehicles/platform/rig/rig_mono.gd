## The running gear of a monocoque car (P2-527, harness/design/VEHICLE_PLATFORM.md section 4): the layout and the pose
## maths of the parts the chassis file picks in place of the ladder rig (rig_layout.gd). Lean frame (x right, y up over
## the ground at ride, z back), metres. The kinds (kinds()) come from the chassis's front.kind, rear.kind, frame and
## drive (chassis_fit.gd puts them in the fit report's rig block):
## - front "strut" (macpherson_*): a MacPherson strut on each knuckle and one lower arm. The strut's damper body is
##   clamped to the knuckle (it is drawn in the knuckle's mesh: it steers and moves with the hub); the spring, the rod and
##   the top mount run from the spring seat to the top mount, which stays at one height in the body. The whole strut
##   turns with the knuckle as a real strut turns on its top bearing (the physics steers about the wheel centre's
##   vertical line, so the drawn top swings a little), so nothing of it can reach the tyre at any lock.
## - rear "twist_beam" (torsion_beam_*): two trailing arms from fixed bushings to the stub axles, a cross beam between
##   them, a coil spring on each end of the beam and a damper behind each stub axle.
## - rear "leaf_axle" (live_axle_leaf): the live axle beam (rig_parts.gd beam) on a leaf spring each side, drawn in two
##   halves (front eye to the axle clamp, the clamp to the rear shackle), and a damper each side outboard of the leaf.
## - drive: a front drive car gets a drive shaft from the gearbox to each front hub and no prop shaft; a rear drive
##   monocoque (the van) keeps a short prop shaft from its gearbox under the front seats to the pinion.
## Pure maths, unit tested (game/tests/test_rig_mono.gd). No class_name: loaded by path.
extends RefCounted

const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")

## Strut: its axis this far inboard of the tyre's inner face at the spring seat; the top this much further in (the
## kingpin lean); the damper body's foot over the hub; the spring seat over the tyre's top; the top mount over the seat
## at ride.
const STRUT_OUT := 0.078
const STRUT_LEAN := 0.05
const STRUT_FOOT_DY := 0.13
const SEAT_OVER_TYRE := 0.05
const STRUT_TOP_DY := 0.21
## The strut rig's lower arm: its pivot axis in from the wheel centre and under it; its bushings along the car.
const LOWER_IN := 0.37
const LOWER_DY := -0.13
const LOWER_SPREAD := 0.12
const LOWER_NECK := 0.19
## The lower ball joint at least this far inside the rim's radius (its stud and the arm's neck clear the barrel).
const BJ_ROOM := 0.045
## Twist beam: each arm's bushing in from the wheel centre, over it, ahead of it; the arm meets its stub axle this far
## in from the tyre's inner face; the beam this share of the way from the bushing to the stub axle; the spring on the
## beam this far in from the arm and over the beam's axis, its length at ride; the damper's foot behind and under the
## stub axle, its top.
const TB_PIVOT_IN := 0.17
const TB_PIVOT_DY := 0.03
const TB_LEN := 0.48
const TB_STUB_OUT := 0.045
const TB_FRAC := 0.72
const TB_SPRING_IN := 0.10
const TB_SPRING_DY := 0.05
const TB_SPRING_LEN := 0.2
const TB_DAMPER_FOOT := Vector3(0.0, -0.06, 0.08)
const TB_DAMPER_TOP_DY := 0.40
## Leaf axle: the leaf over the axle's spring seat; the eyes this far ahead of and behind the axle, this far over the
## clamp at ride (the leaf's camber); the dampers outboard of the leaf.
const LEAF_HALF := 0.55
const LEAF_CAMBER := 0.05
const LEAF_SEAT_DY := 0.0
const LEAF_DAMPER_IN := 0.14
const LEAF_DAMPER_TOP := Vector3(-0.01, 0.36, 0.15)
## Front drive: the gearbox on the left; its drive shaft joints (x) at the hub line.
const DRIVE_LEFT_X := -0.44
const DRIVE_RIGHT_X := -0.10


## The rig kinds from the fit report's rig block: {frame: ladder|monocoque, front: wishbone|strut, rear:
## coil_axle|leaf_axle|twist_beam, prop: bool, shafts: bool (front drive shafts)}. A report without them is the ladder
## rig (P2-326).
static func kinds(rig: Dictionary) -> Dictionary:
	var fk := str(rig.get("front", "double_wishbone_coil"))
	var rk := str(rig.get("rear", "live_axle_coil"))
	var drive := str(rig.get("drive", "rear"))
	var rear := "coil_axle"
	if rk.begins_with("torsion_beam") or rk.begins_with("twist_beam"):
		rear = "twist_beam"
	elif rk == "live_axle_leaf":
		rear = "leaf_axle"
	return {"frame": "monocoque" if str(rig.get("frame", "ladder")) == "monocoque" else "ladder",
		"front": "strut" if fk.begins_with("macpherson") else "wishbone", "rear": rear,
		"prop": drive != "front", "shafts": drive != "rear"}


## Adds the monocoque parts' points to a layout L (rig_layout.gd from_tune): per front wheel a strut corner, per rear
## wheel a twist beam arm or a leaf, the drive shaft joints, the engine's rear face and the gearbox output.
static func extend(L: Dictionary, k: Dictionary) -> void:
	var r: float = L.r
	var w: float = L.w
	var zf: float = L.zf
	var zr: float = L.zr
	var hr: float = L.hr
	L["kinds"] = k
	if k.front == "strut":
		# the ball joints come in from Layout.BJ on a small rim, so the lower arm's neck and stud pass inside the barrel
		L["bj"] = minf(Layout.BJ, float(L.rimR) - BJ_ROOM)
		var corners := {}
		for i: int in L.front:
			var h: Vector3 = L.hubs[i]
			var s := signf(h.x)
			var ax := absf(h.x)
			var sx := w * 0.5 + STRUT_OUT
			var seat_dy := r + SEAT_OVER_TYRE
			corners[i] = {
				"side": s, "coilFrac": 0.0, "bj": L.bj,
				"lowerPivot": Vector3(s * (ax - LOWER_IN), r + LOWER_DY, h.z),
				# hub frame (before the steer): the damper's foot, the spring seat, the top mount (x only: its height is
				# fixed in the Lean frame at topY)
				"foot": Vector3(-s * sx, STRUT_FOOT_DY, 0.0), "seat": Vector3(-s * sx, seat_dy, 0.0),
				"topX": -s * (sx + STRUT_LEAN), "topY": h.y + seat_dy + STRUT_TOP_DY,
			}
			# (front_pose reads a coil top: the strut's top mount at ride, in the Lean frame)
			corners[i]["coilTop"] = Vector3(h.x - s * (sx + STRUT_LEAN), h.y + seat_dy + STRUT_TOP_DY, h.z)
		L["corners"] = corners
	if k.rear == "twist_beam":
		var arms := {}
		for i: int in L.rear:
			var h: Vector3 = L.hubs[i]
			var s := signf(h.x)
			var ax := absf(h.x)
			var stub := Vector3(-s * (w * 0.5 + TB_STUB_OUT), 0.0, 0.0)
			var beam_y := lerpf(r + TB_PIVOT_DY, h.y, TB_FRAC)
			arms[i] = {
				"side": s, "pivot": Vector3(s * (ax - TB_PIVOT_IN), r + TB_PIVOT_DY, h.z - TB_LEN), "stub": stub,
				"springTop": Vector3(s * (ax - TB_PIVOT_IN - TB_SPRING_IN), beam_y + TB_SPRING_DY + TB_SPRING_LEN, 0.0),
				"damperTop": Vector3(s * (ax - TB_PIVOT_IN), r + TB_DAMPER_TOP_DY, h.z + 0.02),
			}
		L["twist"] = arms
	elif k.rear == "leaf_axle":
		var leaves := {}
		for i: int in L.rear:
			var s := signf((L.hubs[i] as Vector3).x)
			var xs := s * (hr - Layout.REAR_COIL_IN)
			var y_eye := r + Layout.BEAM_SEAT + LEAF_SEAT_DY + LEAF_CAMBER
			leaves[i] = {"side": s, "clamp": Vector3(xs, Layout.BEAM_SEAT + LEAF_SEAT_DY, 0.0),
				"eye": Vector3(xs, y_eye, zr - LEAF_HALF), "shackle": Vector3(xs, y_eye, zr + LEAF_HALF),
				"damperFoot": Vector3(s * (hr - LEAF_DAMPER_IN), -0.02, 0.06),
				"damperTop": Vector3(s * (hr - LEAF_DAMPER_IN + LEAF_DAMPER_TOP.x), r + LEAF_DAMPER_TOP.y, zr + LEAF_DAMPER_TOP.z)}
		L["leaves"] = leaves
	# the engine: across the front ahead of the axle on a front drive car (its rear face at engineZ), under the front
	# seats on a rear drive monocoque with the gearbox behind it (its output at gearboxOut, the prop's front end)
	if k.shafts:
		L["engineZ"] = zf - 0.08
		var y := (L.hubs[L.front[0]] as Vector3).y
		L["shaftInner"] = {"l": Vector3(DRIVE_LEFT_X, y, zf), "r": Vector3(DRIVE_RIGHT_X, y, zf)}
	else:
		L["engineZ"] = zf + 0.95
		L["gearboxOut"] = Vector3(0.0, 0.36, zf + 1.45)


## A strut corner posed for a hub height (Lean y): in the hub's frame (before its steer) the spring seat, the top and
## the spring's length (the rig draws the spring, rod and top mount from the seat to the top).
static func strut_pose(c: Dictionary, hub_y: float) -> Dictionary:
	var seat: Vector3 = c.seat
	var top := Vector3(float(c.topX), float(c.topY) - hub_y, 0.0)
	return {"seat": seat, "top": top, "coilLen": seat.distance_to(top)}


## A twist beam arm posed for its hub (Lean): the stub axle's end of the arm, the beam's point on it, the spring's seat
## (on the beam, in from the arm), top and length, the damper's foot and top.
static func twist_pose(a: Dictionary, hub: Vector3) -> Dictionary:
	var end: Vector3 = hub + (a.stub as Vector3)
	var p: Vector3 = a.pivot
	var b := p.lerp(end, TB_FRAC)
	var s: float = a.side
	var seat := b + Vector3(-s * TB_SPRING_IN, TB_SPRING_DY, 0.0)
	var st: Vector3 = a.springTop
	var top := Vector3(st.x, st.y, b.z)
	# the damper's bracket hangs from the arm (rig_mono_parts.gd twist_arm): its foot turns with the arm
	var ab := aim_y_right(p, end, 1.0).orthonormalized()
	var foot := end + ab * Vector3(TB_DAMPER_FOOT.y, TB_DAMPER_FOOT.z, 0.0)
	return {"end": end, "beam": b, "seat": seat, "top": top, "coilLen": seat.distance_to(top), "foot": foot,
		"damperTop": a.damperTop, "damperLen": foot.distance_to(a.damperTop)}


## A leaf posed for the axle beam's frame: the clamp (Lean), the front eye and the rear shackle, the front half's
## length (the leaf's "spring length" the rig checks) and the rear half's, the damper's foot and top.
static func leaf_pose(f: Dictionary, beam: Transform3D) -> Dictionary:
	var c: Vector3 = beam * (f.clamp as Vector3)
	var foot: Vector3 = beam * (f.damperFoot as Vector3)
	return {"clamp": c, "eye": f.eye, "shackle": f.shackle, "coilLen": (f.eye as Vector3).distance_to(c),
		"rearLen": c.distance_to(f.shackle), "foot": foot, "damperTop": f.damperTop, "damperLen": foot.distance_to(f.damperTop)}


## A basis whose Y runs from a to b scaled to their distance over len0, its Z kept square to it toward the car's right
## (a part along the car: local X is then up for one running back), never mirrored.
static func aim_y_right(a: Vector3, b: Vector3, len0: float) -> Basis:
	var d := b - a
	var len := d.length()
	var y := d / maxf(1e-9, len)
	var z := (Vector3.RIGHT - y * y.dot(Vector3.RIGHT)).normalized()
	var x := y.cross(z)
	return Basis(x, y * (len / len0), z)


## A basis whose X runs from a to b scaled to their distance over len0, Z square to it toward the back (a part across
## the car), never mirrored.
static func aim_x(a: Vector3, b: Vector3, len0: float) -> Basis:
	var d := b - a
	var len := d.length()
	var x := d / maxf(1e-9, len)
	var z := (Vector3.BACK - x * x.dot(Vector3.BACK)).normalized()
	var y := z.cross(x)
	return Basis(x * (len / len0), y, z)
