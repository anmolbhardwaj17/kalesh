## Delhi habits of the zone traffic (P2-161, game/ai/traffic.gd): what an agent does besides following its lane.
## Horns: when a signal turns green, the drivers behind the first of a queue that has not moved sound theirs (each by
## its kind's `horn` share, a moment after the change, later the further back); a driver stopped behind a body that
## stands in its lane (not a red) does too, every few seconds. Moving over: an agent held up by a body that stands, or
## that crawls well under the agent's own speed, moves to the lane beside it when no body is in that lane's way,
## on a steered curve (its body turns toward the new lane and straightens, P2-546); it keeps its place across the
## lane (`bias`: two-wheelers ride side by side). An agent that stands very long far from the player with no red
## ahead is taken out (counted: `stuck`).
## Static: the traffic node holds the state. Every draw comes from the traffic's seeded rng.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const Indicators := preload("res://ai/traffic_indicators.gd")

## Seconds an agent stands behind a body before it looks at the lane beside it, and between two tries.
const BLOCKED_S := 2.5
const CHANGE_REST_S := 6.0
## No moving over this near the end of a piece (the junction mouth), metres.
const END_KEEP_M := 30.0
## (P2-546) A move across the lane is a steered curve: about this many seconds of driving at the speed it starts at,
## and never steeper than this slope at its middle (0.75: about 37 degrees, a pull-out at walking pace).
const CURVE_S := 2.6
const CURVE_MAX_SLOPE := 0.75
## (P2-546) Under this speed (m/s) a body on a long curve takes the rest on a tight one (a pull-out at walking pace),
## and the corner of a turned body passes another's side by at least CLEAR_M metres.
const CRAWL_V := 2.0
## (P2-546) A turned body turns about its rear axle, this share of its half length behind its middle.
const PIVOT_K := 0.6
const CLEAR_M := 0.15
## (P2-546) The most a traffic body's front wheels turn, radians (about 34 degrees).
const STEER_MAX := 0.6
## Seconds between two horns of one driver.
const HORN_REST_S := 6.0
## (P2-629) Seconds an agent stands queued behind a vehicle nobody drives before it takes a gap in the lane beside that
## the body coming up there can stop for (its own brake, PULL_REACT_S of reaction and PULL_ROOM_M to spare), not only
## a long empty stretch: in dense flow a scooter stood 40 s and more behind the empty car.
const PATIENT_S := 6.0
const PULL_REACT_S := 0.3
const PULL_ROOM_M := 1.0
## (P2-629) How far back it looks for a body coming up in the lane beside, metres.
const PULL_LOOK_M := 40.0
## (P2-790) Metres to spare past SIDE_M when an agent edges over in its own lane round a vehicle nobody drives.
const EDGE_SPARE_M := 0.05
## (P2-790) Within this bumper gap of a vehicle nobody drives in its path, an agent on its curve across the lane that
## has not stood since it began (a.stood) stops behind it first, as one in its lane does (the owner's order, P2-576):
## a two-wheeler moving over behind the empty car rode past it at 2.3 m/s. Metres.
const STOP_FIRST_M := 8.0
## (P2-790) Under this speed (m/s) an agent counts as stood behind a vehicle nobody drives.
const STOOD_V := 0.3


## One tick of an agent's habits. `lead` is the body that limits its room (-1 none), `cruise` the speed it would
## like, `near` true when that body is inside its easing distance.
static func step(t: Node, a: Dictionary, i: int, p: Dictionary, dt: float, lead: int, cruise: float, near: bool) -> void:
	var k: Dictionary = a.k
	var now: float = t.now
	# a horn that was due at the green
	if float(a.horn_at) > 0.0 and now >= float(a.horn_at):
		a.horn_at = 0.0
		if float(a.speed) < 1.5:
			t.sound_horn(a, "green")
	elif float(a.wait) > 3.0 and not bool(a.held) and lead >= 0 and now - float(a.horn_t) > HORN_REST_S:
		a.horn_t = now
		if t.rng.randf() < float(k.get("horn", 0.0)):
			t.sound_horn(a, "blocked")
	# the lane beside: held up by a body that stands, or that crawls
	a.lc = maxf(0.0, float(a.lc) - dt)
	# (P2-629) a kind that keeps its lane (the bus) still goes round a vehicle nobody drives when it stands behind it,
	# or it queued behind the empty car for ever
	var keeps := not bool(k.get("lane_change", true))
	# (P2-790) a vehicle nobody drives that reaches only partly into its lane: it stops behind it first (the owner's
	# order, P2-576), then edges over in its own lane to pass it (one moving over picks its place in the new lane so in
	# _move_over: a place changed on its curve restarted the curve where it stood, too near the car to clear it)
	if str(a.from) == "" and lead >= 0 and float(a.wait) > BLOCKED_S and str(p.kind) == "lane":
		edge_over(a, t.bodies[lead], p)
	# (P2-791) moving over, it stood behind a vehicle nobody drives that reaches into the new lane: its place there was
	# picked before the car stood (the player still drove it), so it is picked again clear of the car, and the curve
	# goes on from the turn it has (auto 60 stood turned on s3815.3:2 for the whole watch, its curve aimed at the car)
	elif str(a.from) != "" and lead >= 0 and a.has("stood") and str(p.kind) == "lane":
		edge_over(a, t.bodies[lead], p)
	if keeps and float(a.lc) <= 0.0 and float(a.wait) > BLOCKED_S and lead >= 0 and not bool(a.held) and str(a.from) == "" \
		and str(p.kind) == "lane" and TG.still_ahead(i, t.bodies, TG.LOOK_M) \
		and float(p.length) - float(a.s) > END_KEEP_M and float(a.s) > 4.0:
		_move_over(t, a, i)
	if float(a.lc) <= 0.0 and lead >= 0 and not bool(a.held) and str(a.from) == "" and not keeps and str(p.kind) == "lane":
		var lead_b: Dictionary = t.bodies[lead]
		var lead_v := float(lead_b.get("speed", 0.0))
		var blocked := float(a.wait) > BLOCKED_S
		# (P2-576) behind a vehicle nobody drives it stops first and then goes round (the owner's order: see it, slow,
		# stop behind it, pass when the lane beside is clear), never swings out at speed; (P2-635) nor does a body in the
		# queue behind it: one that swung out past a slowing scooter 11 m behind the car passed it at 3.5 m/s
		var slow := near and float(a.speed) < cruise * 0.8 and lead_v < cruise * 0.7 and not lead_b.has("still") \
			and not TG.still_ahead(i, t.bodies, TG.LOOK_M)
		if (blocked or slow) and float(p.length) - float(a.s) > END_KEEP_M and float(a.s) > 4.0:
			if Indicators.ready_over(t, a, i):
				_move_over(t, a, i)
	# a jam that never clears, out of the player's sight (a zone's; the live ring takes its own out, traffic_live.gd)
	if not live(t) and float(a.wait) > float(t.ZONE_STUCK_S) and not bool(a.held):
		var focus: Vector3 = t._focus()
		if Vector2((a.p as Vector3).x - focus.x, (a.p as Vector3).z - focus.z).length() > 60.0:
			t.audit.stuck += 1
			_note_stuck(t, a, lead)
			t.lost(a, "stuck")


## (P2-790) Agent a's lead b is a vehicle nobody drives that reaches into a's band only partly (the player left it
## off its lane's middle, toward this lane): a, stood behind it BLOCKED_S (step), moves its place across its lane
## (bias; in _move_over, its place in the new lane before its curve begins) away from it, far enough that from there it passes it by
## SIDE_M and EDGE_SPARE_M, when the lane has that room; its steered curve there is judged as a pull-out (room_ahead,
## a.edge). A car left 1.2 m off the middle of s3815.2:2 reached 0.3 m into s3815.3:2: the agents of
## both lanes stood behind it, and an auto nosed out of the one lane waited for good on the queue of the other.
## (P2-791) `driven`: the car the player sits in (`drv`) counts too (the place picked in _move_over). True when it
## edges over.
static func edge_over(a: Dictionary, b: Dictionary, p: Dictionary, driven := false) -> bool:
	if not (b.has("still") or (driven and b.has("drv"))):
		return false
	# the car's side from where a ends up (its place, bias), not from where it stands
	var bias := float(a.get("bias", 0.0))
	var side := ((b.p as Vector3) - (a.p as Vector3)).dot(a.l) - (bias - float(a.get("lat", 0.0)))
	var need := float(a.hw) + TG.side_reach(a, b) + TG.SIDE_M + EDGE_SPARE_M
	if absf(side) < 0.05 or absf(side) >= need:
		return false
	var want := bias - signf(side) * (need - absf(side))
	var room := maxf(0.0, float(p.get("width", 0.0)) * 0.5 - float(a.hw) - 0.12)
	if absf(want) > room:
		# too little lane for SIDE_M: as far over as the lane allows, when that passes the car by CLEAR_M (a car on a
		# bend of s3815 is turned against the lanes and reaches 1.3 m across them); it passes by that margin (still_m)
		want = -signf(side) * room
		var past := absf(side - (want - bias))
		if signf(side - (want - bias)) != signf(side) or past < float(a.hw) + TG.side_reach(a, b) + CLEAR_M:
			return false
		a.still_m = maxf(CLEAR_M, past - float(a.hw) - TG.side_reach(a, b) - EDGE_SPARE_M)
	if absf(want - bias) > 0.01:
		a.bias = want
	a.edge = true
	return true


## (P2-788) What an agent taken out as stuck stood behind, kept in audit.stuckList (the first 6): the run names it.
static func _note_stuck(t: Node, a: Dictionary, lead: int) -> void:
	var list: Array = t.audit.get("stuckList", [])
	if list.size() >= 6:
		return
	var ap: Vector3 = a.p
	var row := {"id": a.id, "kind": a.kind, "piece": a.piece, "s": snappedf(float(a.s), 0.1), "lat": snappedf(float(a.lat), 0.01),
		"from": a.from, "yaw": snappedf(float(a.get("yaw", 0.0)), 0.01), "pos": [snappedf(ap.x, 0.1), snappedf(ap.z, 0.1)], "t": snappedf(float(t.now), 0.1)}
	if lead >= 0 and lead < (t.bodies as Array).size():
		var b: Dictionary = t.bodies[lead]
		var bp: Vector3 = b.get("dp", b.p)
		row["lead"] = {"id": b.get("id", -1), "kind": b.get("kind", "player" if not b.has("still") else "still"), "piece": b.get("piece", ""),
			"speed": snappedf(float(b.get("speed", 0.0)), 0.01), "pos": [snappedf(bp.x, 0.1), snappedf(bp.z, 0.1)], "hl": b.hl, "free": snappedf(float(a.free), 0.01),
			"leadFree": snappedf(float(b.get("free", INF)), 0.01), "wait": snappedf(float(b.get("wait", 0.0)), 0.1), "held": b.get("held", false)}
		var hd: Vector3 = a.get("hd", a.f)
		var bh: Vector3 = b.get("hd", b.f)
		row["geo"] = {"af": [snappedf((a.f as Vector3).x, 0.001), snappedf((a.f as Vector3).z, 0.001)], "ahd": [snappedf(hd.x, 0.001), snappedf(hd.z, 0.001)],
			"adp": [snappedf((a.get("dp", ap) as Vector3).x, 0.01), snappedf((a.get("dp", ap) as Vector3).z, 0.01)], "ap": [snappedf(ap.x, 0.01), snappedf(ap.z, 0.01)],
			"bhd": [snappedf(bh.x, 0.001), snappedf(bh.z, 0.001)], "bp": [snappedf((b.p as Vector3).x, 0.01), snappedf((b.p as Vector3).z, 0.01)], "bdp": [snappedf(bp.x, 0.01), snappedf(bp.z, 0.01)], "ahw": a.hw, "bhw": b.hw}
	list.append(row)
	t.audit["stuckList"] = list


## Across the lane: toward its own place on a steered curve (P2-546). The sideways move is tied to the distance
## driven, never to time: a body that stands does not move sideways, and one that moves runs a smooth S (a cubic of the
## metres driven over the curve's length, which grows with its speed when the curve starts; from a standing start the
## smoothstep). a.yaw (radians, left of the lane) is the curve's own slope, so the body faces the way it goes. A body
## that slows under CRAWL_V on a long curve takes the rest on a tighter one from where it is, its turn kept (a pull-out
## round a body that stands). While it moves over to the lane beside it goes on only while no body is in the band it
## still has to cross: before it begins it drives straight on; nosed out at a crawl it stops turned and waits; at
## speed it keeps to its curve (the band was free when it began).
static func slide(t: Node, a: Dictionary, i: int, dt: float) -> void:
	var off := float(a.lat) - float(a.bias)
	if absf(off) <= 0.02 and float(a.get("cu", 1.0)) >= 1.0:
		a.lat = a.bias
		a.from = ""
		a.yaw = 0.0
		a.erase("edge")
		a.erase("stood")
		a.erase("still_m")
		return
	var moving := str(a.from) != ""
	var speed := float(a.speed)
	# a new curve from where it stands (a lane change, or its place across the lane moved), or a tighter one when slow
	if float(a.get("cu", 1.0)) >= 1.0 or absf(float(a.get("cb", INF)) - float(a.bias)) > 0.01:
		# (P2-769) from the turn it has now: a lane change begun while the last curve still turned the body (a slow
		# pull-out goes on for metres) left from slope 0, and the body snapped straight in one tick (an auto on
		# s5150.3:1 slid 0.1 m sideways at 23 degrees, golden_pd01_life)
		_curve(a, tan(float(a.get("yaw", 0.0))))
	elif speed < CRAWL_V and (1.0 - float(a.cu)) * float(a.cl) > curve_length(a, absf(off)) + 0.5:
		_curve(a, tan(float(a.get("yaw", 0.0))))
	var step := speed * dt
	if step <= 0.0:
		a.yaw = 0.0 if float(a.cu) <= 0.0 and float(a.get("cm", 0.0)) == 0.0 else float(a.get("yaw", 0.0))
		return
	if moving and not TG.side_free(i, t.bodies, t.grid, t.CELL_M, -off, 1.0, 1.5, float(a.cu) > 0.0):
		if float(a.cu) <= 0.0 and float(a.get("cm", 0.0)) == 0.0:
			# not begun: it goes on straight beside the body and looks again (P2-769: a body still turned from its last
			# curve, cm not 0, cannot go straight at once; it keeps to its curve below, as one already on it)
			a.yaw = 0.0
			return
		if speed < CRAWL_V:
			# nosed out with a body in the band it still has to cross: it takes this step back, stops turned where
			# it is and waits (no sideways move and no straight step with its body turned)
			a.s = float(a.s) - step
			a.dist = float(a.dist) - step
			a.speed = 0.0
			a.free = 0.0
			return
		# at speed it keeps to its curve: the band was free when it began
	var u := minf(1.0, float(a.cu) + step / float(a.cl))
	a.cu = u
	var c := curve_at(a, u)
	a.lat = c.x
	a.yaw = atan(c.y)
	if u >= 1.0:
		a.lat = a.bias
		a.from = ""
		a.yaw = 0.0
		a.erase("edge")
		a.erase("stood")
		a.erase("still_m")


## Starts a curve from where the agent is (its lat) to its place (bias), leaving at slope `slope` (dlat/ds).
static func _curve(a: Dictionary, slope: float) -> void:
	var across := float(a.bias) - float(a.lat)
	a.c0 = a.lat
	a.cb = a.bias
	a.cu = 0.0
	a.cl = curve_length(a, absf(across))
	# a turn already toward its place, no steeper than the cubic takes without going past it
	# (P2-791) by its size: a turn to the right (slope and across both under 0) was clamped to 0, and the body snapped
	# straight in one tick when its place moved on its curve
	a.cm = clampf(absf(slope), 0.0, 2.0 * absf(across) / float(a.cl)) * signf(across) if slope * across > 0.0 else 0.0


## The curve at progress u (0..1): Vector2(lat, dlat/ds). A cubic Hermite from (c0, slope cm) to (cb, slope 0) over
## cl metres: the smoothstep when it leaves straight.
static func curve_at(a: Dictionary, u: float) -> Vector2:
	var p0 := float(a.c0)
	var p1 := float(a.cb)
	var length := float(a.cl)
	var m0 := float(a.get("cm", 0.0)) * length
	var u2 := u * u
	var u3 := u2 * u
	var lat := (2.0 * u3 - 3.0 * u2 + 1.0) * p0 + (u3 - 2.0 * u2 + u) * m0 + (3.0 * u2 - 2.0 * u3) * p1
	var d := (6.0 * u2 - 6.0 * u) * p0 + (3.0 * u2 - 4.0 * u + 1.0) * m0 + (6.0 * u - 6.0 * u2) * p1
	return Vector2(lat, d / length)


## The length of a curve across `across` metres for agent a, from its speed now: about CURVE_S seconds of driving,
## never so short that the turn passes CURVE_MAX_SLOPE (the steepest a slow pull-out turns) nor under its own length.
static func curve_length(a: Dictionary, across: float) -> float:
	var steep := across * 1.5 / CURVE_MAX_SLOPE
	return maxf(maxf(steep, float(a.hl) * 2.0 + 1.0), float(a.speed) * CURVE_S)


## (P2-546) The room ahead of agent i (the footprint scan: Vector2(room, body)). While it moves over, a body it leaves
## (in its way where it is, not where it goes) stops limiting its room once its curve takes the turned body's inner
## front corner past that body's side before the corner reaches it; until then it brakes for it as before.
static func room_ahead(t: Node, a: Dictionary, i: int) -> Vector2:
	var merge := live(t)
	var fr: Vector2 = TG.free_ahead(i, t.bodies, t.grid, t.CELL_M, 0.0, merge)
	# (P2-790) stood behind a vehicle nobody drives in its path: kept until its curve across the lane ends (slide)
	var lead_still := int(fr.y) >= 0 and (t.bodies[int(fr.y)] as Dictionary).has("still")
	if lead_still and float(a.speed) < STOOD_V:
		a.stood = true
	# (P2-790) an agent edging over in its own lane round a vehicle nobody drives (a.edge) is judged the same way
	if (str(a.from) == "" and not a.has("edge")) or int(fr.y) < 0 or float(a.get("cu", 1.0)) >= 1.0:
		return fr
	var aim := float(a.bias) - float(a.lat)
	var fr2: Vector2 = TG.free_ahead(i, t.bodies, t.grid, t.CELL_M, aim, merge)
	var b: Dictionary = t.bodies[int(fr.y)]
	# (P2-635) the real bumper gap: behind a still body the scan's room is STILL_GAP_M short of it (a scooter judged
	# from that room stood behind an empty car for the whole watch)
	var gap := fr.x + (TG.STILL_GAP_M if b.has("still") else 0.0)
	# (P2-790) near a vehicle nobody drives it stops behind it first, however its curve would clear it
	if lead_still and gap < STOP_FIRST_M and not a.has("stood"):
		return fr
	if int(fr2.y) == int(fr.y) or not _clears(a, b, gap, signf(aim)):
		return fr
	return fr2


## (P2-1013) True when the traffic runs the live ring (traffic_live.gd; a test host may have no opts).
static func live(t: Node) -> bool:
	var o: Variant = t.get("opts")
	return o is Dictionary and (o as Dictionary).has("live")


## True when agent a, on its curve from where it is, gets its inner front corner (toward the side `dir`, +1 left) past
## body b's near side by CLEAR_M before that corner comes within `room` metres ahead (the bumper gap to b now).
static func _clears(a: Dictionary, b: Dictionary, room: float, dir: float) -> bool:
	var hl := float(a.hl)
	var hw := float(a.hw)
	var r: Vector3 = (b.p as Vector3) - (a.p as Vector3)
	# its near side, a turned body's corner included
	var edge := r.dot(a.l) * dir + TG.side_reach(a, b) + CLEAR_M
	var lat0 := float(a.lat)
	var u0 := float(a.cu)
	var length := float(a.cl)
	for n in 27:
		# the middle's travel, up to a body length past the gap (the corner reaches the gap before the middle has gone
		# that far), from where it stands
		var x := (room + hl) * float(n) / 26.0
		var u := minf(1.0, u0 + x / length)
		var c := curve_at(a, u)
		var y := atan(absf(c.y))
		var d := hl * PIVOT_K
		# (P2-792) the inner front corner (its right one when it turns left) swings forward as the body turns about its
		# rear axle (by hw sin y), not back: read the other way, an auto pulling out from 1 m behind the player's car
		# put that corner 0.3 m into the car's rear (golden_pd01_corridor_day t 28.65)
		var fwd := x + (d + hl) * cos(y) - d + hw * sin(y) - hl
		var side := (c.x - lat0) * dir + (d + hl) * sin(y) - hw * cos(y)
		if fwd >= room:
			return side >= edge
	return false


## (P2-546) The way the body at `pos` faces: the lane's heading `dir` turned by its curve across the lane (a.yaw,
## left); keeps its steer and where it stood (a.at). The footprint (a.f, a.l) stays the lane's: a turned
## footprint changed what the scans let through (2026-11-27 run: stuck agents, a bus into a scooter).
static func facing(a: Dictionary, dir: Vector3, pos: Vector3) -> Vector3:
	var yaw := float(a.get("yaw", 0.0))
	var look := dir if absf(yaw) < 1e-5 else dir.rotated(Vector3.UP, yaw)
	var moved := (pos - (a.get("at", pos) as Vector3)).length()
	var flat := Vector3(look.x, 0.0, look.z).normalized()
	steer(a, flat, moved)
	a.at = pos
	Bodies.turn_wheels(a, moved if moved < 5.0 else 0.0)
	return look


## (P2-546) Where the body at path point `pos` is drawn: turned about its rear axle (PIVOT_K of its half length
## behind its middle), as a car steers, so its tail stays in its lane and only its nose goes toward the new one. The
## rear axle runs on the curve, so the body faces the way that point goes. Keeps the drawn middle in a.dp (the
## overlap test reads it with a.hd).
static func pose(a: Dictionary, dir: Vector3, pos: Vector3) -> Transform3D:
	var look := facing(a, dir, pos)
	var at := pos
	if absf(float(a.get("yaw", 0.0))) > 1e-5:
		var d := float(a.hl) * PIVOT_K
		at = pos + (Vector3(look.x, 0.0, look.z).normalized() - Vector3(dir.x, 0.0, dir.z).normalized()) * d
	a.dp = at
	return Transform3D(Basis.looking_at(look, Vector3.UP), at)


## (P2-546) The front wheels' angle (a.steer, radians, left) the body's turn asks for: its heading's change over the
## metres it moved, through a wheelbase of about 60 percent of its length, eased so a bend of the lane line reads as
## a steer and not a twitch. a.hd keeps the last heading.
static func steer(a: Dictionary, h: Vector3, moved: float) -> void:
	var was: Vector3 = a.get("hd", h)
	a.hd = h
	if moved < 0.01 or moved > 5.0:
		return
	var turn := was.signed_angle_to(h, Vector3.UP)
	var want := clampf(atan(float(a.hl) * 1.2 * turn / moved), -STEER_MAX, STEER_MAX)
	a.steer = lerpf(float(a.get("steer", 0.0)), want, clampf(moved * 0.5, 0.05, 1.0))


## Moves the agent to the lane beside its own when one is there, open to its mode and free; else it waits a little
## before it looks again.
static func _move_over(t: Node, a: Dictionary, i: int) -> void:
	var lanes: RefCounted = t.lanes
	var at: Vector3 = a.p
	# (P2-790) the vehicle nobody drives in its path, whatever stands between (the queue behind it); (P2-791) or the
	# car the player sits in, which may be left there while this agent is on its curve
	var lead := TG.still_index(i, t.bodies, TG.LOOK_M, true)
	for sib: String in siblings(str(a.piece)):
		var q: Dictionary = lanes.piece(sib)
		if q.is_empty() or str(q.kind) != "lane" or not LaneRouter.usable(q, str(a.mode)):
			continue
		var c: Dictionary = lanes.closest_on(sib, at.x, at.y, at.z, 3.0)
		if c.is_empty():
			continue
		var shift := ((c.pos as Vector3) - at).dot(a.l)
		if absf(shift) < 1.5 or absf(shift) > 5.0 or float(q.length) - float(c.t) < END_KEEP_M * 0.5:
			continue
		var back := 6.0 + maxf(0.0, 10.0 - float(a.speed))
		# (P2-629) queued a while behind a vehicle nobody drives: a gap the body coming up behind can stop for will do
		var patient := float(a.wait) > PATIENT_S and float(a.speed) < 0.5 and TG.still_ahead(i, t.bodies, TG.LOOK_M)
		if patient:
			if not TG.side_free(i, t.bodies, t.grid, t.CELL_M, shift, 0.0, 4.0) or not behind_clear(t, i, shift):
				continue
		elif not TG.side_free(i, t.bodies, t.grid, t.CELL_M, shift, back, 4.0):
			continue
		a.from = a.piece
		a.piece = sib
		a.s = float(c.t)
		a.nxt = ""
		a.erase("red")
		a.erase("go")
		# where it stands now, measured from the new lane's middle
		a.lat = -shift
		a.cu = 1.0
		var room := maxf(0.0, float(q.width) * 0.5 - float(a.hw) - 0.12)
		a.bias = clampf(float(a.bias), -room, room)
		# (P2-790) a vehicle nobody drives it moves over to pass may reach into the new lane too: its place there keeps
		# clear of it when the lane has the room
		if lead >= 0 and lead < (t.bodies as Array).size():
			edge_over(a, t.bodies[lead], q, true)
		a.lc = CHANGE_REST_S
		a.wait = 0.0
		t.audit.laneChanges += 1
		return
	a.lc = 1.0


## (P2-629) True when every body coming up behind agent i in the band it sweeps `shift` metres across (the lane beside)
## can stop before it: its bumper gap at least its speed over PULL_REACT_S, its braking distance at its own brake and
## PULL_ROOM_M. A body that stands there leaves PULL_ROOM_M.
static func behind_clear(t: Node, i: int, shift: float) -> bool:
	var A: Dictionary = t.bodies[i]
	var ap: Vector3 = A.p
	var af: Vector3 = A.f
	var al: Vector3 = A.l
	for j in (t.bodies as Array).size():
		var B: Dictionary = t.bodies[j]
		if j == i or not bool(B.get("vis", true)):
			continue
		var r: Vector3 = (B.get("dp", B.p) as Vector3) - ap
		if absf(r.y) > 3.0:
			continue
		var fwd := r.dot(af)
		var reach := float(A.hl) + float(B.hl)
		if fwd >= 0.0 or fwd < -PULL_LOOK_M - reach:
			continue
		var side := r.dot(al)
		var clear := float(A.hw) + TG.side_reach(A, B) + TG.SIDE_M
		if side <= minf(0.0, shift) - clear or side >= maxf(0.0, shift) + clear or absf(side) <= clear - TG.SIDE_M * 0.5:
			continue
		var v := maxf(0.0, float(B.get("speed", 0.0)))
		var brake := float((B.get("k", {}) as Dictionary).get("brake", 4.0))
		if -fwd - reach < v * PULL_REACT_S + v * v / (2.0 * maxf(1.0, brake)) + PULL_ROOM_M:
			return false
	return true


## The lane pieces beside a piece: the same strip and part, one lane to either side ("s3815.2:1" -> s3815.3:1 and
## s3815.1:1); the caller checks they are lanes of the loaded tiles.
static func siblings(piece_id: String) -> PackedStringArray:
	var out := PackedStringArray()
	var colon := piece_id.rfind(":")
	var dot := piece_id.rfind(".", colon)
	if colon < 0 or dot < 0:
		return out
	var lane := piece_id.substr(dot + 1, colon - dot - 1)
	if not lane.is_valid_int():
		return out
	for step_by: int in [1, -1]:
		out.append("%s.%d%s" % [piece_id.substr(0, dot), int(lane) + step_by, piece_id.substr(colon)])
	return out


## A signal group changed: on green, the drivers queued behind the first one sound their horns.
static func on_aspect(t: Node, id: String, group: String, aspect: int) -> void:
	if t.zone == null or aspect != 2:
		return
	for pid: String in t.signals.approaches_of(id, group):
		var queue: Array = []
		for j: int in t.by_piece.get(pid, []):
			if j < t.agents.size() and float(t.agents[j].speed) < 0.5 and bool(t.agents[j].held):
				queue.append(t.agents[j])
		queue.sort_custom(func(x: Dictionary, y: Dictionary) -> bool: return float(x.s) > float(y.s))
		for rank in range(1, queue.size()):
			var a: Dictionary = queue[rank]
			if t.rng.randf() < float((a.k as Dictionary).get("horn", 0.0)) * (0.5 if rank == 1 else 1.0):
				a.horn_at = float(t.now) + t.rng.randf_range(0.3, 1.1) + 0.3 * rank


## (traffic.gd _think, moved here in P2-1111) The bumper to bumper room to the nearest agent ahead on this piece (in its way: not one riding beside it) or, near
## the piece's end, on the piece it leads into (INF when none).
static func gap_ahead(t: Node, a: Dictionary, i: int, p: Dictionary) -> float:
	var best := INF
	var left := float(p.length) - float(a.s)
	for j: int in t.by_piece.get(a.piece, []):
		if j == i:
			continue
		var b: Dictionary = t.agents[j]
		if float(b.s) > float(a.s) and absf(float(b.lat) - float(a.lat)) < float(a.hw) + float(b.hw) + TG.SIDE_M:
			best = minf(best, float(b.s) - float(a.s) - float(a.hl) - float(b.hl))
	if left < 40.0:
		for nid: Variant in ([a.nxt] if str(a.nxt) != "" else p.next):
			for j: int in t.by_piece.get(str(nid), []):
				var b: Dictionary = t.agents[j]
				best = minf(best, left + float(b.s) - float(a.hl) - float(b.hl))
	return best
