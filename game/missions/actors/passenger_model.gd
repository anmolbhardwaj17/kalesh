## The pure logic of a passenger group (P2-1074, GAMEPLAY_TRACK.md GP-11): no nodes, no autoloads; passenger.gd feeds
## it the auto and steps it on SimClock, tests drive it directly. A group is 1 to 4 people who wait at a hail point,
## board the auto when it stops within BOARD_R, ride on the seats of its rear bench, react to a near miss or a crash
## and get off at the drop, walking AWAY_M from the auto before they go.
##   Group states: waiting -> boarding -> riding -> alighting -> done; thrown (a crash over THROWN_KMH) ends a ride.
##   Person states: wait, walk_in (to the door), climb (door to seat), seated, climb_out, walk_out, gone, thrown.
## The car is a Dictionary {xf: Transform3D (the drawn body's frame: origin on the ground under its middle, facing -Z,
## the Lean node of the player's vehicle), speed (m/s), driven (the player drives it)}; seats and the door are in that
## frame (passenger data `seats`, `door`). World positions are Vector3 (y from the caller's ground).
## Events (strings) come back from step(): board, seated:<i>, all_seated, alight, off:<i>, all_off, done, thrown.
## Near miss (GP-11): the auto passes another body with under NEAR_GAP_M between their footprints at over NEAR_KMH.
## Crash: the change of the auto's velocity over CRASH_WINDOW_S beyond what its brakes can do (BRAKE_MS2); over
## BUMP_KMH it is a bump (a reaction line), over THROWN_KMH the riders are thrown out.
extends RefCounted

const BOARD_R := 6.0
## The auto counts as stopped under this speed (m/s; the mission core's STOP_SPEED).
const STOP_SPEED := 1.0
const WALK_MS := 1.5
## Seconds between one person setting off and the next (they file to the door).
const STAGGER_S := 0.3
## Seconds of the step from the door into the seat, and back out.
const CLIMB_S := 0.45
## Metres from the auto's middle a person who got off walks to before they go.
const AWAY_M := 10.3
## Seconds a person who reached AWAY_M stands before they go.
const LINGER_S := 0.1
const NEAR_GAP_M := 1.5
const NEAR_KMH := 30.0
const CRASH_WINDOW_S := 0.3
const BRAKE_MS2 := 9.0
const BUMP_KMH := 8.0
const THROWN_KMH := 22.0
## Seconds between two reaction lines, and between two near misses of the same body.
const REACT_GAP_S := 3.0
const SAME_BODY_S := 4.0
## The drawn auto's rear bench (model_veh_auto_rickshaw, read from the GLB: cushion top 0.65 m from z 0.35 to 0.80,
## 1.1 m wide, the backrest at z 0.85): three seats 0.31 m apart (the shoulders inside the canopy sides at 0.68 m), right to left, and the door on its left (kerb) side.
const AUTO_SEATS: Array[Vector3] = [Vector3(0.31, 0.65, 0.6), Vector3(0.0, 0.65, 0.6), Vector3(-0.31, 0.65, 0.6)]
const AUTO_DOOR := Vector3(-1.05, 0.0, 0.55)
const MAX_PEOPLE := 4

var state := "waiting"
## [{i, state, pos: Vector3 world, heading (compass radians), t (s in the state), seat (index), lean}]
var people: Array[Dictionary] = []
var seats: Array[Vector3] = AUTO_SEATS.duplicate()
var door := AUTO_DOOR
## World place of the hail (the people stand round it) and of the drop.
var hail := Vector3.ZERO
var drop := Vector3.ZERO
var drop_r := 12.0
## True once the auto stopped in the drop marker: the runner (drop_off) or the caller sets it.
var at_drop := false
var thrown_kmh := 0.0
var t := 0.0
var _vel: Array = []
var _last_react := -INF
var _near_seen: Dictionary = {}
var _off_sent := false


## people: how many; hail_at: world point; heading: compass radians the waiting people face.
func setup(count: int, hail_at: Vector3, heading: float, drop_at: Vector3) -> void:
	hail = hail_at
	drop = drop_at
	people.clear()
	for i in clampi(count, 1, MAX_PEOPLE):
		people.append({"i": i, "state": "wait", "pos": wait_spot(hail_at, heading, i, count), "heading": heading, "t": 0.0,
			"seat": mini(i, seats.size() - 1), "from": Vector3.ZERO})
	state = "waiting"


## Where person i of n waits: a short row along the kerb round the hail point, facing `heading`.
static func wait_spot(at: Vector3, heading: float, i: int, n: int) -> Vector3:
	var along := Vector3(sin(heading + PI * 0.5), 0.0, -cos(heading + PI * 0.5))
	return at + along * ((float(i) - float(n - 1) * 0.5) * 0.7)


## True when a stopped auto is close enough to the hail to board.
static func should_board(dist: float, speed: float) -> bool:
	return dist <= BOARD_R and absf(speed) < STOP_SPEED


## The world point of a car-frame point.
static func at_car(car_xf: Transform3D, local: Vector3) -> Vector3:
	return car_xf * local


## Compass heading (radians, 0 north, clockwise) of a flat direction.
static func heading_of(d: Vector3) -> float:
	return atan2(d.x, -d.z)


## Steps the group `dt` sim seconds against `car` ({xf, speed, driven}; {} when there is no auto). Answers the events.
func step(dt: float, car: Dictionary) -> Array[String]:
	t += dt
	var out: Array[String] = []
	var has_car := not car.is_empty() and bool(car.get("driven", true))
	var xf: Transform3D = car.get("xf", Transform3D.IDENTITY)
	var speed := absf(float(car.get("speed", 0.0)))
	var stopped := speed < STOP_SPEED
	match state:
		"waiting":
			if has_car and should_board(_flat(xf.origin).distance_to(_flat(hail)), speed):
				state = "boarding"
				for p: Dictionary in people:
					p.state = "walk_in"
					p.t = -STAGGER_S * float(p.i)
				out.append("board")
		"boarding":
			var near := has_car and should_board(_flat(xf.origin).distance_to(_flat(hail)), speed)
			var far := not has_car or _flat(xf.origin).distance_to(_flat(hail)) > BOARD_R + 4.0
			for p: Dictionary in people:
				if far and p.state in ["walk_in", "climb"]:
					# the auto left before they were in: they wait where they are
					p.state = "wait"
					p.t = 0.0
				elif near and p.state == "wait":
					p.state = "walk_in"
					p.t = 0.0
			if people.all(func(p: Dictionary) -> bool: return p.state == "wait"):
				state = "waiting"
	for p: Dictionary in people:
		_person(p, dt, xf, stopped, has_car, out)
	if state == "boarding" and people.all(func(p: Dictionary) -> bool: return p.state == "seated"):
		state = "riding"
		out.append("all_seated")
	if state == "riding" and at_drop and has_car and stopped:
		state = "alighting"
		for p: Dictionary in people:
			p.state = "climb_out"
			p.t = -STAGGER_S * float(people.size() - 1 - int(p.i))
			p.from = p.pos
		out.append("alight")
	if state == "alighting" and not _off_sent and all_off():
		_off_sent = true
		out.append("all_off")
	if state == "alighting" and people.all(func(p: Dictionary) -> bool: return p.state == "gone"):
		state = "done"
		out.append("done")
	return out


func _person(p: Dictionary, dt: float, xf: Transform3D, stopped: bool, has_car: bool, out: Array[String]) -> void:
	p.t = float(p.t) + dt
	match str(p.state):
		"walk_in":
			if float(p.t) < 0.0:
				return
			var to := at_car(xf, door)
			if _walk(p, to, dt):
				p.state = "climb"
				p.t = 0.0
				p.from = p.pos
		"climb":
			var seat := at_car(xf, seats[int(p.seat)])
			var k := clampf(float(p.t) / CLIMB_S, 0.0, 1.0)
			p.pos = (p.from as Vector3).lerp(seat, k)
			if k >= 1.0:
				p.state = "seated"
				p.t = 0.0
				out.append("seated:%d" % int(p.i))
		"seated":
			p.pos = at_car(xf, seats[int(p.seat)])
		"climb_out":
			if float(p.t) < 0.0:
				p.pos = at_car(xf, seats[int(p.seat)])
				p.from = p.pos
				return
			var d := at_car(xf, door)
			var k := clampf(float(p.t) / CLIMB_S, 0.0, 1.0)
			p.pos = (p.from as Vector3).lerp(d, k)
			if k >= 1.0:
				p.state = "walk_out"
				p.t = 0.0
				p.away = away_spot(xf, int(p.i))
				out.append("off:%d" % int(p.i))
		"walk_out":
			if _walk(p, p.away, dt):
				if float(p.get("linger", 0.0)) >= LINGER_S:
					p.state = "gone"
				p.linger = float(p.get("linger", 0.0)) + dt
		"thrown":
			pass


## Where person i walks after the drop: AWAY_M from the auto's middle, out of its left (kerb) side and a little ahead,
## fanned so they do not walk through each other.
static func away_spot(xf: Transform3D, i: int) -> Vector3:
	var ang := deg_to_rad(-35.0 - 14.0 * float(i))
	# the left of a body facing -Z is -X; turned toward the front (-Z) by ang
	var local := Vector3(-cos(ang), 0.0, sin(ang)) * AWAY_M
	return xf * local


## Moves p toward `to` at WALK_MS on the flat (y follows the target's); true when there.
func _walk(p: Dictionary, to: Vector3, dt: float) -> bool:
	var at: Vector3 = p.pos
	var d := _flat(to) - _flat(at)
	var len := d.length()
	var stepm := WALK_MS * dt
	if len <= stepm:
		p.pos = Vector3(to.x, at.y, to.z)
		return true
	var dir := d / len
	p.pos = Vector3(at.x + dir.x * stepm, at.y, at.z + dir.y * stepm)
	p.heading = heading_of(Vector3(dir.x, 0.0, dir.y))
	return false


static func _flat(v: Vector3) -> Vector2:
	return Vector2(v.x, v.z)


## True while people sit in the auto (a near miss or a crash makes them react).
func riding() -> bool:
	return state == "riding" or (state == "boarding" and people.any(func(p: Dictionary) -> bool: return p.state == "seated"))


func all_seated() -> bool:
	return people.all(func(p: Dictionary) -> bool: return p.state == "seated")


## True once every person is out of the auto (walking away or gone).
func all_off() -> bool:
	return state in ["alighting", "done"] and people.all(func(p: Dictionary) -> bool: return p.state in ["walk_out", "gone"])


## The least distance of any person from the auto's middle (flat metres), INF with no people.
func least_distance(car_at: Vector3) -> float:
	var best := INF
	for p: Dictionary in people:
		best = minf(best, _flat(p.pos).distance_to(_flat(car_at)))
	return best


# ---------------------------------------------------------------- near miss and crash


## The flat gap (metres) between two rectangles (centre, forward direction, half size x across and y along); 0 when they
## touch or overlap. Exact for convex shapes: the least distance is from a corner of one to the other.
static func rect_gap(a_at: Vector2, a_fwd: Vector2, a_half: Vector2, b_at: Vector2, b_fwd: Vector2, b_half: Vector2) -> float:
	var ca := _corners(a_at, a_fwd, a_half)
	var cb := _corners(b_at, b_fwd, b_half)
	if _overlap(ca, cb):
		return 0.0
	var best := INF
	for p in ca:
		best = minf(best, _point_rect(p, b_at, b_fwd, b_half))
	for p in cb:
		best = minf(best, _point_rect(p, a_at, a_fwd, a_half))
	return best


static func _corners(at: Vector2, fwd: Vector2, half: Vector2) -> PackedVector2Array:
	var f := fwd.normalized()
	var r := Vector2(-f.y, f.x)
	return PackedVector2Array([at + f * half.y + r * half.x, at + f * half.y - r * half.x, at - f * half.y - r * half.x,
		at - f * half.y + r * half.x])


static func _point_rect(p: Vector2, at: Vector2, fwd: Vector2, half: Vector2) -> float:
	var f := fwd.normalized()
	var r := Vector2(-f.y, f.x)
	var d := p - at
	var u := absf(d.dot(r)) - half.x
	var v := absf(d.dot(f)) - half.y
	return Vector2(maxf(u, 0.0), maxf(v, 0.0)).length()


## Separating axis test of two rectangles' corners.
static func _overlap(a: PackedVector2Array, b: PackedVector2Array) -> bool:
	for poly in [a, b]:
		for k in 4:
			var e: Vector2 = poly[(k + 1) % 4] - poly[k]
			var n := Vector2(-e.y, e.x)
			var amin := INF
			var amax := -INF
			var bmin := INF
			var bmax := -INF
			for q in a:
				amin = minf(amin, q.dot(n))
				amax = maxf(amax, q.dot(n))
			for q in b:
				bmin = minf(bmin, q.dot(n))
				bmax = maxf(bmax, q.dot(n))
			if amax < bmin or bmax < amin:
				return false
	return true


## True for a near miss: a gap under NEAR_GAP_M (but not touching: a touch is a crash) at over NEAR_KMH.
static func is_near_miss(gap: float, speed_ms: float) -> bool:
	return gap > 0.0 and gap < NEAR_GAP_M and absf(speed_ms) * 3.6 > NEAR_KMH


## Records a near miss of body `key` at sim time t; true when it is a new one (the same body counts once per
## SAME_BODY_S).
func near_miss(key: int) -> bool:
	var last := float(_near_seen.get(key, -INF))
	_near_seen[key] = t
	return t - last > SAME_BODY_S


## Feeds the auto's velocity of this tick; answers the crash change (km/h): the velocity change over CRASH_WINDOW_S
## less what the brakes can do in that time, 0 when none.
func push_velocity(v: Vector3, dt: float) -> float:
	_vel.append([t, v])
	while _vel.size() > 2 and t - float(_vel[0][0]) > CRASH_WINDOW_S:
		_vel.pop_front()
	var worst := 0.0
	for s: Array in _vel:
		var span := maxf(t - float(s[0]), dt)
		var dv := ((s[1] as Vector3) - v).length() - BRAKE_MS2 * span
		worst = maxf(worst, dv)
	return worst * 3.6


## Forgets the velocity history (a retry, a teleport of the game's own staging).
func reset_motion() -> void:
	_vel.clear()


## "none", "bump" (a reaction line) or "thrown" for a crash change of `kmh`.
static func severity(kmh: float) -> String:
	if kmh >= THROWN_KMH:
		return "thrown"
	if kmh >= BUMP_KMH:
		return "bump"
	return "none"


## True when a reaction line may play now (one every REACT_GAP_S); marks it played.
func react() -> bool:
	if t - _last_react < REACT_GAP_S:
		return false
	_last_react = t
	return true


## The riders thrown out by a crash of `kmh`: each lands beside the auto (left and right, spread along it), the group
## is thrown. Answers true the first time.
func throw_out(xf: Transform3D, kmh: float) -> bool:
	if state == "thrown":
		return false
	state = "thrown"
	thrown_kmh = kmh
	for p: Dictionary in people:
		if p.state in ["seated", "climb", "climb_out"]:
			var side := -1.0 if int(p.i) % 2 == 0 else 1.0
			p.pos = xf * Vector3(side * 1.6, 0.0, 0.4 + 0.6 * float(p.i))
			p.state = "thrown"
			p.t = 0.0
	return true


# ---------------------------------------------------------------- snapshot


func snapshot() -> Dictionary:
	return {"state": state, "people": people.map(func(p: Dictionary) -> Dictionary: return p.duplicate()), "at_drop": at_drop,
		"thrown_kmh": thrown_kmh, "off_sent": _off_sent}


func restore(s: Dictionary) -> void:
	state = str(s.get("state", "waiting"))
	at_drop = bool(s.get("at_drop", false))
	_off_sent = bool(s.get("off_sent", false))
	thrown_kmh = float(s.get("thrown_kmh", 0.0))
	people.clear()
	for p: Dictionary in s.get("people", []):
		people.append(p.duplicate())
	reset_motion()
	_near_seen.clear()
	_last_react = -INF


# ---------------------------------------------------------------- data


## The checks a passenger group of game/data/passengers.json must pass ({people: [{who, row, look, band, height}],
## lines: {near, crash, board?, drop?: {set, ids}}}): a list of error strings, empty when good.
static func validate_group(id: String, g: Variant) -> Array[String]:
	var out: Array[String] = []
	if not (g is Dictionary):
		out.append("group %s is not an object" % id)
		return out
	var ps: Variant = g.get("people")
	if not (ps is Array) or (ps as Array).is_empty() or (ps as Array).size() > MAX_PEOPLE:
		out.append("group %s: people must be a list of 1 to %d" % [id, MAX_PEOPLE])
	else:
		for k in (ps as Array).size():
			var p: Variant = ps[k]
			if not (p is Dictionary) or str(p.get("who", "")) == "" or str(p.get("row", "")) == "" or str(p.get("look", "")) == "":
				out.append("group %s person %d needs who, row and look" % [id, k + 1])
			elif not (p.get("height") is float or p.get("height") is int) or float(p.height) < 1.0 or float(p.height) > 1.9:
				out.append("group %s person %d: height must be 1.0 to 1.9 m" % [id, k + 1])
	var ls: Variant = g.get("lines")
	if not (ls is Dictionary):
		out.append("group %s needs lines {near, crash}" % id)
	else:
		for need: String in ["near", "crash"]:
			var l: Variant = ls.get(need)
			if not (l is Dictionary) or str(l.get("set", "")) == "" or not (l.get("ids") is Array) or (l.ids as Array).is_empty():
				out.append("group %s: lines.%s must be {set, ids}" % [id, need])
	return out
