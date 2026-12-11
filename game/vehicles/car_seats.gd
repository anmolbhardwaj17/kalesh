## The front seats of a physics car (P2-1150): where a seated body's hips go in the vehicle's Lean frame (vehicle_core.gd:
## origin on the ground under the centre of mass, -Z forward, +X right, up +Y), and which look a body may wear there.
## Delhi cars are right hand drive: the driver sits on +X, the front passenger on -X.
## The hip point is the H-point (the hip joint of a seated adult); a seat is found, in order:
##   1. a platform car's body pack mounts seat_driver and seat_front (the same mounts the cockpit view and the interior
##      take, platform/assembler.gd mount()),
##   2. the model's row of game/data/vehicles/car_seats.json (measured from the model's windscreen and roof),
##   3. estimate(): from the tune's wheel hardpoints and collision box (any other car).
## Pure apart from seat_of() reading the vehicle; no class_name, loaded by path. The runtime is game/ai/car_riders.gd.
extends RefCounted

const DATA := "res://data/vehicles/car_seats.json"
const SEATS := ["driver", "front"]
const MOUNT := {"driver": "seat_driver", "front": "seat_front"}
## A driver's hands go this far behind the steering wheel's centre (its near rim, m), and a lead whose clip holds its
## hands short of that leans in by at most MAX_REACH_M (the hips move forward on the cushion).
const RIM_NEAR_M := 0.12
const MAX_REACH_M := 0.3
## The crowd clips a seat plays, best first: the Mixamo drive (the two male bodies carry it), else the sitting idle.
const CROWD_CLIPS := {"driver": ["drive", "sit_a"], "front": ["sit_a", "drive"]}
## The lead library's clips (humanoid_anim.gd STATES): Driving at the wheel, Sitting_Idle beside it.
const LEAD_CLIPS := {"driver": ["Driving", "Sitting_Idle"], "front": ["Sitting_Idle", "Driving"]}

static var _data: Dictionary = {}
static var _read := false


## The seat table ({models: {model id: {driver: [x, y, z], front: [x, y, z]}}}), read once.
static func data() -> Dictionary:
	if not _read:
		_read = true
		var v: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
		_data = v if v is Dictionary else {}
	return _data


## Faults of a seat table: each model row has both seats as three numbers, the driver on the right (x > 0), the front
## passenger on the left, the two at one height and one place along the car, hips between 0.3 and 1.2 m up and within
## 2.5 m of the middle. Empty when it is sound.
static func validate(d: Dictionary) -> PackedStringArray:
	var bad := PackedStringArray()
	var models: Variant = d.get("models")
	if not (models is Dictionary) or (models as Dictionary).is_empty():
		bad.append("models: none")
		return bad
	for id: String in models:
		var row: Variant = models[id]
		if not (row is Dictionary):
			bad.append("%s: not an object" % id)
			continue
		var pts := {}
		for s: String in SEATS:
			var p: Variant = (row as Dictionary).get(s)
			if not (p is Array) or (p as Array).size() != 3 or not (p as Array).all(func(x: Variant) -> bool: return x is float or x is int):
				bad.append("%s.%s: want [x, y, z]" % [id, s])
				continue
			pts[s] = Vector3(float(p[0]), float(p[1]), float(p[2]))
		if pts.size() < 2:
			continue
		var dr: Vector3 = pts.driver
		var fr: Vector3 = pts.front
		if dr.x <= 0.15:
			bad.append("%s.driver: x %.2f is not on the right (right hand drive)" % [id, dr.x])
		if fr.x >= -0.15:
			bad.append("%s.front: x %.2f is not on the left" % [id, fr.x])
		if absf(dr.y - fr.y) > 0.05 or absf(dr.z - fr.z) > 0.1:
			bad.append("%s: the front seats are not side by side" % id)
		for s: String in pts:
			var p: Vector3 = pts[s]
			if p.y < 0.3 or p.y > 1.2 or absf(p.z) > 2.5:
				bad.append("%s.%s: hips at %s are outside a car" % [id, s, p])
		var w: Variant = (row as Dictionary).get("wheel")
		if w != null:
			if not (w is Array) or (w as Array).size() != 3:
				bad.append("%s.wheel: want [x, y, z]" % id)
				continue
			var wp := Vector3(float(w[0]), float(w[1]), float(w[2]))
			var ahead := dr.z - wp.z
			if absf(wp.x - dr.x) > 0.1 or ahead < 0.3 or ahead > 1.0 or wp.y < dr.y + 0.1 or wp.y > dr.y + 0.6:
				bad.append("%s.wheel: %s is not before the driver's chest" % [id, wp])
	return bad


## A seat's H-point from the car's size alone: wheel hardpoints (Lean frame z of the front and rear axles, -Z is the
## front), the half width of the body and the top of the roof over the ground. The hips sit half way along the
## wheelbase, 0.2 of the body's width in from the middle, 0.95 m under the roof (a seated adult's head clears it by
## about 10 cm).
static func estimate(seat: String, front_z: float, rear_z: float, half_w: float, roof_y: float) -> Vector3:
	var x := clampf(half_w * 0.4, 0.3, 0.45)
	var z := (front_z + rear_z) * 0.5
	var y := clampf(roof_y - 0.95, 0.45, 1.0)
	return Vector3(x if seat == "driver" else -x, y, z)


## The seat's H-point of vehicle `v` in its Lean frame, or Vector3(NAN, ...) for a seat that is not one of SEATS.
static func seat_of(v: Node, seat: String) -> Vector3:
	if not SEATS.has(seat):
		return Vector3(NAN, NAN, NAN)
	var kit: Variant = v.get("body_kit")
	if kit != null and kit.has_method("mount"):
		var m: Dictionary = kit.mount(str(MOUNT[seat]))
		if m.get("pos") is Vector3:
			return m.pos
	var t: Variant = v.get("tune")
	var model := str(t.get("model")) if t != null else ""
	var row: Variant = (data().get("models", {}) as Dictionary).get(model)
	if row is Dictionary and (row as Dictionary).get(seat) is Array:
		var p: Array = row[seat]
		return Vector3(float(p[0]), float(p[1]), float(p[2]))
	if t == null:
		return estimate(seat, -1.3, 1.3, 0.9, 1.5)
	var fz := 0.0
	var rz := 0.0
	var nf := 0
	var nr := 0
	for w: Array in t.wheels:
		if float(w[2]) < 0.0:
			fz += float(w[2])
			nf += 1
		else:
			rz += float(w[2])
			nr += 1
	var half: Vector3 = t.box_half
	var roof := float(t.ride_height()) + float(t.box_y) + half.y
	return estimate(seat, fz / maxf(1.0, nf), rz / maxf(1.0, nr), half.x, roof)


## The steering wheel's centre of vehicle `v` in its Lean frame: the pack's steering_wheel mount, the model row's
## wheel, else 0.68 m ahead of and 0.28 m over the driver's hips.
static func wheel_of(v: Node) -> Vector3:
	var kit: Variant = v.get("body_kit")
	if kit != null and kit.has_method("mount"):
		var m: Dictionary = kit.mount("steering_wheel")
		if m.get("pos") is Vector3:
			return m.pos
	var t: Variant = v.get("tune")
	var row: Variant = (data().get("models", {}) as Dictionary).get(str(t.get("model")) if t != null else "")
	if row is Dictionary and (row as Dictionary).get("wheel") is Array:
		var p: Array = row.wheel
		return Vector3(float(p[0]), float(p[1]), float(p[2]))
	return seat_of(v, "driver") + Vector3(0.0, 0.28, -0.68)


## How far (m, along the car's Z) a driver's body moves so its hands, held at `hands_z` by its clip, reach the wheel's
## near rim: forward only (negative), at most MAX_REACH_M; 0 when they reach it already.
static func reach_shift(hands_z: float, wheel_z: float) -> float:
	return clampf(wheel_z + RIM_NEAR_M - hands_z, -MAX_REACH_M, 0.0)


## "lead" for a lead's look id, "crowd" for a row of bodies.json (its `bodies` list), "" for anything else.
static func look_kind(look: String, leads: Dictionary, bodies: Dictionary) -> String:
	if leads.has(look):
		return "lead"
	for b: Dictionary in bodies.get("bodies", []):
		if str(b.get("id", "")) == look:
			return "crowd"
	return ""


## The clip a body plays in `seat`: the first of the seat's list (CROWD_CLIPS or LEAD_CLIPS) that `has` holds, or "".
static func clip_for(seat: String, lead: bool, has: Array) -> String:
	for c: String in (LEAD_CLIPS if lead else CROWD_CLIPS).get(seat, []):
		if has.has(c):
			return c
	return ""


## The largest drift of a drawn transform from where it should be: the origin's distance (m) and, for the basis, the
## distance its unit axes' tips moved (m at one metre), whichever is larger.
static func offset_m(drawn: Transform3D, want: Transform3D) -> float:
	var d := drawn.origin.distance_to(want.origin)
	var a := drawn.basis.orthonormalized()
	var b := want.basis.orthonormalized()
	for i in 3:
		d = maxf(d, a[i].distance_to(b[i]))
	return d
