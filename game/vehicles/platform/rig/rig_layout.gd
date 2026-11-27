## The layout of the visible running gear (P2-326, harness/design/VEHICLE_PLATFORM.md section 4): every mount, pivot and
## frame point of a platform car in the vehicle's Lean frame (origin on the ground under the centre of mass at the ride
## position, east +X right, -Z front, +Y up, metres), from its tune (hardpoints, tyre, travel, collision box) and its
## fit report. Pure maths, unit tested (game/tests/test_rig.gd).
## Front: double wishbones. The ball joints sit on the steering axis, the vertical line through the wheel centre, so a
## steered wheel turns about its own centre (as the physics does) and the arms never move with the steer. Each arm
## swings about its frame pivot to meet its ball joint; the hub moves straight up and down as the physics moves it, so
## an arm's length follows within a few percent. The coil and damper stand on the lower arm and meet a tower on the
## frame. Rear: a live axle beam between the two rear hubs (it tilts with them), a coil and damper on each end under the
## kicked up frame rail, the prop shaft from the gearbox to the differential's pinion.
## The frame rails' bottom in the middle of the car is the collision box bottom (a stand under the frame carries it).
## No class_name: loaded by path.
extends RefCounted

## Ball joints above and below the wheel centre on the steering axis (inside the rim barrel, inboard of the disc).
const BJ := 0.15
## Each arm's two legs meet this far inboard of its ball joint; a single neck runs on to the joint (it passes the rim
## barrel's inboard edge).
const NECK := 0.14
## Front corner, from the wheel centre inward and up: lower arm pivot, upper arm pivot, the coil's axis, the coil top.
## Each arm is level half way through the wheel's travel, so it stretches least (the physics moves the hub straight
## up and down where a real wishbone swings it through an arc; the drawn arm takes up the difference, 5 to 6 percent
## at the ends of the travel).
const LOWER_IN := 0.325
const LOWER_DY := -0.155
const UPPER_IN := 0.31
const UPPER_DY := 0.145
const COIL_IN := 0.235
const COIL_TOP_DY := 0.35
## The coil seat stands this far above the lower arm's axis.
const PERCH := 0.035
## Arm bushings along the car either side of the axle line.
const LOWER_SPREAD := 0.13
const UPPER_SPREAD := 0.24
## Rear: the coil on the axle this far in from the hub, its seat over the axle tube's centre; the rail over the axle.
const REAR_COIL_IN := 0.225
const BEAM_SEAT := 0.045
const REAR_COIL_LEN := 0.206
## The pinion flange on the differential, in the beam frame.
const PINION := Vector3(0.0, 0.02, -0.22)
## Frame rails: width and height of the section; the frame's half width in front (between the wheels), in the middle
## and at the rear, measured in from the wheel centres.
const RAIL_W := 0.07
const RAIL_H := 0.16
const RAIL_FRONT_IN := 0.365
const RAIL_MID_IN := 0.265
const RAIL_REAR_IN := 0.225
## The frame stands this far above the collision box bottom (the box bottom face and the rails' do not share a plane).
const RAIL_LIFT := 0.004
const RAIL_FRONT_Y := 0.30
const TOWER_IN := 0.325


## The layout from a platform tune ({} when the tune is not a platform car). Every point in the Lean frame at ride.
static func from_tune(t: Resource) -> Dictionary:
	if t == null or not t.has_meta("platform_fit"):
		return {}
	var rep: Dictionary = t.get_meta("platform_fit")
	var rig: Dictionary = rep.get("rig", {})
	var ride: float = t.ride_height()
	var r: float = t.radius
	var hubs: Array[Vector3] = []
	var front: Array[int] = []
	var rear: Array[int] = []
	for i in t.wheels.size():
		var w: Array = t.wheels[i]
		# the wheel centre at the ride position: the hardpoint less the ride length (Lean = body + ride)
		hubs.append(Vector3(float(w[0]), float(w[1]) + ride - t.rest, float(w[2])))
		if bool(w[3]):
			front.append(i)
		else:
			rear.append(i)
	var zf := hubs[front[0]].z if not front.is_empty() else -1.3
	var zr := hubs[rear[0]].z if not rear.is_empty() else 1.3
	var hf := absf(hubs[front[0]].x) if not front.is_empty() else 0.725
	var hr := absf(hubs[rear[0]].x) if not rear.is_empty() else 0.725
	var bottom: float = t.box_y - t.box_half.y + ride + RAIL_LIFT
	var half_len: float = t.box_half.z
	# an imported body's ends (its needs' overhangs, P2-335): the frame ends 0.18 m inside the nearer one, so it never
	# shows past a bumper when the body is not centred on the car's origin
	var hp: Dictionary = (t.get_meta("platform_fit") as Dictionary).get("hardpoints", {}) if t.has_meta("platform_fit") else {}
	var bf := float(hp.get("bodyFrontZ", NAN))
	var br := float(hp.get("bodyRearZ", NAN))
	if not is_nan(bf) and not is_nan(br):
		half_len = minf(half_len, minf(-bf, br) - 0.18)
	var rim_in := float(rig.get("rimIn", 17.0))
	var L := {
		"r": r, "w": float(t.wheel_width), "rimR": rim_in * 0.0254 * 0.5, "rimW": float(rig.get("rimWidthIn", 7.0)) * 0.0254,
		"discR": float(rig.get("discM", 0.30)) * 0.5, "rim": str(rig.get("rim", "alloy_6")),
		"hubs": hubs, "front": front, "rear": rear, "zf": zf, "zr": zr, "hf": hf, "hr": hr,
		"up": t.travel_up, "down": t.travel_down, "bottom": bottom, "halfLen": half_len,
		# the exhaust (P2-328, rig_exhaust.gd): pipes, side, tip, fuel and the tip at the body's exit mount
		"exhaust": rig.get("exhaust", {}),
	}
	# front corners, per wheel (side +1 right, -1 left)
	var corners := {}
	for i in front:
		var h := hubs[i]
		var s := signf(h.x)
		var ax := absf(h.x)
		corners[i] = {
			"side": s,
			"lowerPivot": Vector3(s * (ax - LOWER_IN), r + LOWER_DY, h.z),
			"upperPivot": Vector3(s * (ax - UPPER_IN), r + UPPER_DY, h.z),
			"coilTop": Vector3(s * (ax - COIL_IN), r + COIL_TOP_DY, h.z),
			"coilFrac": (LOWER_IN - COIL_IN) / LOWER_IN,
		}
	L["corners"] = corners
	# rear springs: the seat on the beam (beam frame) and the top under the rail (Lean)
	var rear_springs := {}
	for i in rear:
		var s := signf(hubs[i].x)
		rear_springs[i] = {"side": s, "seat": Vector3(s * (hr - REAR_COIL_IN), BEAM_SEAT, 0.0),
			"top": Vector3(s * (hr - REAR_COIL_IN), r + BEAM_SEAT + REAR_COIL_LEN, zr)}
	L["rearSprings"] = rear_springs
	# the gearbox output (fixed in the frame) and the frame rails' path (right side; the left is its mirror)
	L["gearboxOut"] = Vector3(0.0, 0.42, zf + 1.10)
	var y_over := r + BEAM_SEAT + REAR_COIL_LEN
	var xf := hf - RAIL_FRONT_IN
	var xm := (hf + hr) * 0.5 - RAIL_MID_IN
	var xr := hr - RAIL_REAR_IN
	# [x, bottom y, z] of each rail point
	L["rail"] = [
		Vector3(xf, RAIL_FRONT_Y, -half_len + 0.15), Vector3(xf, RAIL_FRONT_Y, zf + 0.45), Vector3(xm, bottom, zf + 0.95),
		Vector3(xm, bottom, zr - 0.80), Vector3(xr, y_over, zr - 0.30), Vector3(xr, y_over, zr + 0.40),
		Vector3(xr, y_over - 0.07, half_len - 0.15),
	]
	L["tower"] = {"in": TOWER_IN}
	return L


## The rail's centre line x and bottom y at a z (linear between its points).
static func rail_at(L: Dictionary, z: float) -> Vector2:
	var pts: Array = L.rail
	if z <= (pts[0] as Vector3).z:
		return Vector2((pts[0] as Vector3).x, (pts[0] as Vector3).y)
	for i in pts.size() - 1:
		var a: Vector3 = pts[i]
		var b: Vector3 = pts[i + 1]
		if z <= b.z:
			var u := (z - a.z) / maxf(1e-6, b.z - a.z)
			return Vector2(lerpf(a.x, b.x, u), lerpf(a.y, b.y, u))
	var e: Vector3 = pts[-1]
	return Vector2(e.x, e.y)


## A front corner posed for a hub position (Lean): ball joints, the coil seat on the lower arm and the coil length.
## `knuckle`: the knuckle's basis (a bent one leans, P2-338): its ball joints turn with it about the hub.
static func front_pose(c: Dictionary, hub: Vector3, knuckle := Basis.IDENTITY) -> Dictionary:
	# a small rim's corner (P2-527) brings its ball joints in from BJ (rig_mono.gd)
	var bj := float(c.get("bj", BJ))
	var lbj := hub + knuckle * Vector3(0, -bj, 0)
	var ubj := hub + knuckle * Vector3(0, bj, 0)
	var lp: Vector3 = c.lowerPivot
	var d := lbj - lp
	# the seat: a share of the way along the lower arm, PERCH above its axis (the arm's own up in the x, y plane)
	var n := Vector3(-d.y, d.x, 0.0).normalized() * signf(d.x)
	if n.y < 0.0:
		n = -n
	var seat := lp + d * float(c.coilFrac) + n * PERCH
	var top: Vector3 = c.coilTop
	return {"lbj": lbj, "ubj": ubj, "seat": seat, "top": top, "coilLen": seat.distance_to(top)}


## The rear axle beam's frame from the two rear hubs (Lean): origin between them, X from the left hub to the right,
## Z the car's length axis made square to it.
static func beam_frame(left: Vector3, right: Vector3) -> Transform3D:
	var x := (right - left).normalized()
	var z := (Vector3.BACK - x * x.dot(Vector3.BACK)).normalized()
	var y := z.cross(x)
	return Transform3D(Basis(x, y, z), (left + right) * 0.5)


## A rear spring posed for the beam frame: its seat (Lean), top and length.
static func rear_pose(s: Dictionary, beam: Transform3D) -> Dictionary:
	var seat: Vector3 = beam * (s.seat as Vector3)
	var top: Vector3 = s.top
	return {"seat": seat, "top": top, "coilLen": seat.distance_to(top)}


## A basis whose Y axis runs from a to b, scaled along Y to their distance over `len0` (a positive scale, never a
## mirror). The X axis stays square to the car's length where it can.
static func aim_y(a: Vector3, b: Vector3, len0: float) -> Basis:
	var d := b - a
	var len := d.length()
	var y := d / maxf(1e-9, len)
	var ref := Vector3.BACK if absf(y.z) < 0.9 else Vector3.RIGHT
	var x := y.cross(ref).normalized()
	var z := x.cross(y)
	return Basis(x, y * (len / len0), z)


## The basis of an arm from its pivot to its ball joint: local +X along the arm (scaled to the length over len0), local
## Z the pivot axis (the car's length). A left arm is the right one turned half round about Y (it is symmetric front to
## back), never mirrored.
static func aim_arm(pivot: Vector3, joint: Vector3, len0: float) -> Basis:
	var d := joint - pivot
	var len := Vector2(d.x, d.y).length()
	var s := len / len0
	if d.x >= 0.0:
		return Basis(Vector3.BACK, atan2(d.y, d.x)) * Basis.from_scale(Vector3(s, 1, 1))
	return Basis(Vector3.BACK, atan2(-d.y, -d.x)) * Basis(Vector3.UP, PI) * Basis.from_scale(Vector3(s, 1, 1))
