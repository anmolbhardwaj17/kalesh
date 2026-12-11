## The chaser's pure logic (P2-1075, GAMEPLAY_TRACK.md GP-12): a mission car that hunts the player on the lane graph.
## chaser.gd feeds it the car and the player each sim tick and turns its answer into pedals; this file holds no node.
## States: hunt (the player is seen, or was seen and the car goes to where), search (it reached the last seen point
## and drives on the way the player went), caught (within CAUGHT_M for CAUGHT_S), lost (no line of sight and over
## LOST_M for LOST_S), and for the cameo mode (the police jeep): cameo (follows for cameo_s, never catches), leave (it
## turns off at the next junction on the path chaser.gd builds with leave_path()), off (past the turn), and pinned
## (P2-1077: a cameo with pin_s above 0 pins a player who stands within PIN_M of it for pin_s while it follows: M02's
## 'The police stopped you'; the jeep then stands); P2-1152, a cameo with a way in from a side arm (set_entry,
## cameo_entry.gd) starts held (standing up the arm out of sight until the player nears the junction: RELEASE_S at
## their speed, at least RELEASE_MIN_M), enter (down the arm to its stop line), meet (standing at the stop line, its nose
## to the player's road, until the player has passed the mouth or MEET_MAX_S), then cameo (cameo_s counts from here);
## and for the flee mode (P2-1143, M03's stolen car): flee (it drives
## to its place `dest` on routes chaser.gd asks for, turning away from the player at junctions, flee_model.gd), arrived
## (within ARRIVE_M of the place; it stands) and away (the player more than AWAY_M behind for AWAY_S: 'He got away').
## Driving: pure pursuit on a look-ahead point of the route (routed again every ROUTE_S), straight at the player when
## seen within DIRECT_M, a speed that slows for bends and small roads and holds a gap behind the player; signals are
## ignored and traffic is met only by physics. A car that wants to move and does not reverses out (an unstick).
## Points are world metres (east +X, north -Z); headings are compass radians (0 north, east PI/2).
extends RefCounted

const CAUGHT_M := 10.0
const CAUGHT_S := 8.0
const LOST_M := 150.0
const LOST_S := 10.0
## chaser:close fires once inside this, again only after the gap opened past CLOSE_OUT_M.
const CLOSE_M := 30.0
const CLOSE_OUT_M := 45.0
const ROUTE_S := 1.0
## Under this speed (m/s) the car stands; a stand longer than STOP_LOG_S away from the player is logged.
const STOP_MS := 0.5
const STOP_LOG_S := 5.0
## A stand within this of the player is the hold behind them, not a stop.
const HOLD_ZONE_M := 16.0
## The gap the hunter closes to, and the cameo's follow gap.
const HOLD_M := 6.5
const CAMEO_HOLD_M := 14.0
## Seen within this, the car steers at the player, not the route.
const DIRECT_M := 30.0
## The search goes on this far past the last seen point, the way the player went.
const SEARCH_M := 80.0
const SMALL_CLS: Array[String] = ["service", "residential", "living_street", "unclassified", "pedestrian", "track"]
const SMALL_KMH := 30.0
const STUCK_S := 1.6
const BACK_S := 1.5
const STEER_GAIN := 2.2
## The cameo turns off away from the player: a way out within this of where they will be is the last choice.
const AVOID_M := 8.0
## Where the player will be when the jeep turns: this many seconds on at their speed.
const AVOID_S := 5.0
## The cameo turns off at the latest at this junction after its follow ends, the player's way or not.
const MAX_JUNCTIONS := 3
## P2-1077: the cameo pins a player standing (under PIN_MS) within PIN_M of it (its follow gap is CAMEO_HOLD_M).
const PIN_M := 20.0
const PIN_MS := 1.5
## P2-1143, the flee mode: the gap over which the player falls behind, and for how long until the car got away.
const AWAY_M := 300.0
const AWAY_S := 10.0
## The car is at its place within this (m).
const ARRIVE_M := 25.0
## A fleeing car asks for its route this often (its place does not move), and at once near the route's end.
const FLEE_ROUTE_S := 4.0
const FLEE_REROUTE_LEFT_M := 60.0
## Its speed cap on a small road (a getaway pushes harder than a hunter).
const FLEE_SMALL_KMH := 40.0
## P2-1152, the way in from a side arm: released when the player is this many seconds of their speed from the mouth,
## or this near (m); the arm is driven at most at ENTER_KMH; the meet ends once the player is PASSED_M past the mouth
## (along their way) or after MEET_MAX_S.
const RELEASE_S := 6.0
const RELEASE_MIN_M := 40.0
const ENTER_KMH := 30.0
const MEET_MAX_S := 12.0
const PASSED_M := 4.0

var mode := "hunt"
var state := "hunt"
var top_kmh := 70.0
var cameo_s := 20.0
## P2-1077: seconds a standing player near the cameo takes to be pinned (0: never) and the time so far.
var pin_s := 0.0
var pin_t := 0.0
## P2-1143: the place a fleeing car runs to (Vector3.INF: none) and the seconds the player has been over AWAY_M behind.
var dest := Vector3.INF
var away_t := 0.0
## Seconds the car stood (under STOP_MS) while it should move, over the whole run: its stuck time.
var stand_s := 0.0
var t := 0.0
var dist := INF
var los := true
var close := false
var close_t := 0.0
var lost_t := 0.0
var last_seen := Vector3.INF
var last_vel := Vector3.ZERO
## True while the car is on a small road (chaser.gd reads the piece under it).
var small := false
var path := PackedVector3Array()
var route_t := INF
var routes := 0
var stop_t := 0.0
var max_stop_s := 0.0
## The stands over STOP_LOG_S: [{at: [x, z], s, state}].
var stops: Array = []
var stuck_t := 0.0
var back_t := 0.0
var unsticks := 0
var _back_steer := 0.0
var _seg := 1
## The leave path's turn piece entered (cameo).
var turned := false
## P2-1152: the junction mouth of the way in (Vector3.INF: none), the seconds of the follow (cameo_s counts these), the
## meet's seconds, the player's distance to the mouth at the release and the nearest it came while held.
var mouth := Vector3.INF
var cameo_t := 0.0
var meet_t := 0.0
var release_m := -1.0
var held_min_m := INF


func setup(chase_mode: String, top: float, cameo: float, pin := 0.0, to := Vector3.INF) -> void:
	mode = chase_mode
	state = {"cameo": "cameo", "flee": "flee"}.get(mode, "hunt")
	top_kmh = top
	cameo_s = cameo
	pin_s = pin if mode == "cameo" else 0.0
	dest = to if mode == "flee" else Vector3.INF


func active() -> bool:
	return state in ["hunt", "search", "cameo", "leave", "off", "flee", "enter"]


## P2-1152: the way in from a side arm: held at the first point of `arm` (the drive to the stop line) until released.
func set_entry(junction_mouth: Vector3, arm: PackedVector3Array) -> void:
	mouth = junction_mouth
	path = arm
	_seg = 1
	state = "held"
	held_min_m = INF


## True once the player at `pp` moving `vel` is past the mouth: PASSED_M beyond it along their way (or, standing, along
## the jeep's own way out, the mouth to where the player is).
func player_passed(pp: Vector3, vel: Vector3) -> bool:
	if mouth == Vector3.INF:
		return true
	var d := Vector2(pp.x - mouth.x, pp.z - mouth.z)
	var v := Vector2(vel.x, vel.z)
	if v.length() < 0.5:
		return false
	return d.dot(v.normalized()) > PASSED_M


## True when the car should ask for a new route now (every ROUTE_S while it hunts, searches or follows; a fleeing car
## every FLEE_ROUTE_S, or every ROUTE_S once its route has under FLEE_REROUTE_LEFT_M left: `left`).
func wants_route(left := INF) -> bool:
	if state == "flee":
		return route_t >= FLEE_ROUTE_S or (left < FLEE_REROUTE_LEFT_M and route_t >= ROUTE_S)
	return state in ["hunt", "search", "cameo"] and route_t >= ROUTE_S


## Where the route goes: the player while seen (or in the cameo), the last seen point a little on the way they went
## while not, and on past it in the search.
func target(player_pos: Vector3) -> Vector3:
	if state == "flee" and dest != Vector3.INF:
		return dest
	if state == "cameo" or (los and state in ["hunt", "search"]) or last_seen == Vector3.INF:
		return player_pos
	var v := Vector3(last_vel.x, 0.0, last_vel.z)
	var dir := v.normalized() if v.length() > 1.0 else Vector3.ZERO
	if state == "search":
		return last_seen + dir * SEARCH_M
	return last_seen + v * 1.5


func set_route(points: PackedVector3Array) -> void:
	path = points
	route_t = 0.0
	routes += 1
	_seg = 1


## The leave path of the cameo (from leave_path()).
func set_leave(points: PackedVector3Array) -> void:
	path = points
	_seg = 1


## One tick. me {pos, heading, speed}, pl {pos, vel, speed}, seen: the line of sight this tick. Answers the events
## (close, caught, lost, search, cameo_end, pinned, stop, unstick), without the "chaser:" prefix. P2-1077: a cameo or
## a leaving jeep out of sight over LOST_M for LOST_S is lost as well (the player outran it).
func step(dt: float, me: Dictionary, pl: Dictionary, seen: bool) -> Array[String]:
	var evs: Array[String] = []
	t += dt
	route_t += dt
	var mp: Vector3 = me.pos
	var pp: Vector3 = pl.pos
	dist = flat(mp, pp)
	los = seen
	if seen:
		last_seen = pp
		last_vel = pl.get("vel", Vector3.ZERO)
	if not close and dist <= CLOSE_M and state in ["hunt", "search", "cameo", "flee"]:
		close = true
		evs.append("close")
	elif close and dist > CLOSE_OUT_M:
		close = false
	match state:
		"held":
			# P2-1152: out of sight up the side arm until the player nears the junction
			var to_m := flat(pp, mouth)
			held_min_m = minf(held_min_m, to_m)
			if to_m <= maxf(RELEASE_MIN_M, float(pl.get("speed", 0.0)) * RELEASE_S):
				state = "enter"
				release_m = to_m
				evs.append("release")
		"enter":
			if player_passed(pp, pl.get("vel", Vector3.ZERO)):
				_join(evs)
			elif path.size() >= 2 and length_of(path) - float(project(path, mp).s) < 1.5 and absf(float(me.speed)) < 0.6:
				state = "meet"
				meet_t = 0.0
				evs.append("meet")
		"meet":
			meet_t += dt
			if player_passed(pp, pl.get("vel", Vector3.ZERO)) or meet_t >= MEET_MAX_S:
				_join(evs)
		"hunt", "search":
			close_t = close_t + dt if dist <= CAUGHT_M else 0.0
			lost_t = lost_t + dt if (not seen and dist > LOST_M) else 0.0
			if close_t >= CAUGHT_S:
				state = "caught"
				evs.append("caught")
			elif lost_t >= LOST_S:
				state = "lost"
				evs.append("lost")
			elif state == "hunt" and not seen and last_seen != Vector3.INF and flat(mp, last_seen) < 12.0:
				state = "search"
				route_t = INF
				evs.append("search")
			elif state == "search" and seen:
				state = "hunt"
				route_t = INF
		"cameo", "leave":
			# P2-1077: a jeep the player outran is lost too (no sight, over LOST_M for LOST_S): M02 loses both
			lost_t = lost_t + dt if (not seen and dist > LOST_M) else 0.0
			if lost_t >= LOST_S:
				state = "lost"
				evs.append("lost")
			elif state == "cameo":
				_cameo_step(dt, pl, evs)
		"flee", "arrived":
			# P2-1143: the player over AWAY_M behind for AWAY_S: he got away (M03's fail), at the place or not
			away_t = away_t + dt if dist > AWAY_M else 0.0
			if away_t >= AWAY_S - 0.0001:
				state = "away"
				evs.append("away")
			elif state == "flee" and dest != Vector3.INF and flat(mp, dest) <= ARRIVE_M:
				state = "arrived"
				evs.append("arrived")
	# a stand away from the player while the car should be moving
	_stand_log(dt, absf(float(me.speed)), mp, evs)
	return evs


func _cameo_step(dt: float, pl: Dictionary, evs: Array[String]) -> void:
	cameo_t += dt
	var standing := float(pl.get("speed", 0.0)) < PIN_MS and dist <= PIN_M
	pin_t = pin_t + dt if (pin_s > 0.0 and standing) else 0.0
	if pin_s > 0.0 and pin_t >= pin_s:
		state = "pinned"
		evs.append("pinned")
	elif cameo_t >= cameo_s:
		state = "leave"
		evs.append("cameo_end")


## P2-1152: from the side arm into the follow: the route is asked at once.
func _join(evs: Array[String]) -> void:
	state = "cameo"
	cameo_t = 0.0
	route_t = INF
	evs.append("join")


func _stand_log(dt: float, sp: float, mp: Vector3, evs: Array[String]) -> void:
	# a fleeing car has no hold behind the player: any stand is a stop (a car or the player in its way)
	if (state in ["hunt", "search", "cameo", "leave"] and sp < STOP_MS and dist > HOLD_ZONE_M) or (state == "flee" and sp < STOP_MS):
		stop_t += dt
		stand_s += dt
		max_stop_s = maxf(max_stop_s, stop_t)
	else:
		if stop_t > STOP_LOG_S:
			stops.append({"at": [snappedf(mp.x, 0.1), snappedf(mp.z, 0.1)], "s": snappedf(stop_t, 0.01), "state": state})
			evs.append("stop")
		stop_t = 0.0


## The pedals for this tick: {throttle, brake, steer} (0..1, 0..1, -1 left .. 1 right).
func drive(dt: float, me: Dictionary, pl: Dictionary) -> Dictionary:
	var out := {"throttle": 0.0, "brake": 0.0, "steer": 0.0}
	var sp := float(me.speed)
	if not active() or (state in ["off", "flee", "enter"] and path.size() < 2):
		out.brake = 1.0 if absf(sp) > 0.4 else 0.0
		return out
	if back_t > 0.0:
		# reversing out: the brake pedal reverses at a standstill (drive_input.gd), the wheel the other way
		back_t -= dt
		out.brake = 1.0
		out.steer = _back_steer
		return out
	var mp: Vector3 = me.pos
	var pp: Vector3 = pl.pos
	var aim := Vector3.INF
	var bend := 0.0
	var left := INF
	var direct := los and state in ["hunt", "search", "cameo"] and dist <= DIRECT_M
	if not direct and path.size() >= 2:
		var pr := project(path, mp, _seg)
		_seg = int(pr.seg)
		var look := maxf(6.0, 3.0 + absf(sp) * 0.7)
		aim = point_at(path, float(pr.s) + look)
		bend = absf(wrapf(heading_at(path, float(pr.s) + 25.0) - heading_at(path, float(pr.s) + 2.0), -PI, PI))
		left = length_of(path) - float(pr.s)
	else:
		aim = pp
	var want := atan2(aim.x - mp.x, -(aim.z - mp.z))
	var err := wrapf(want - float(me.heading), -PI, PI)
	out.steer = clampf(err * STEER_GAIN, -1.0, 1.0)
	var vmax := top_kmh / 3.6
	if state == "enter":
		vmax = minf(vmax, ENTER_KMH / 3.6)
	if small:
		vmax = minf(vmax, (FLEE_SMALL_KMH if state == "flee" else SMALL_KMH) / 3.6)
	var v := maxf(minf(4.0, vmax), vmax * (1.0 - bend / 1.3))
	# a sharp turn toward the aim: slow so the car makes it
	v = minf(v, maxf(3.0, vmax * (1.0 - absf(err) / 1.6)))
	# the gap behind the player: the hunter closes to HOLD_M, the cameo keeps CAMEO_HOLD_M, and on its way off the
	# jeep keeps it too while the player drives ahead of it on the same road
	var ahead := absf(wrapf(compass(mp, pp) - float(me.heading), -PI, PI)) < PI / 4.0
	if (state in ["hunt", "cameo"] and los) or (state in ["leave", "off"] and ahead and dist < 40.0):
		var hold := HOLD_M if state == "hunt" else CAMEO_HOLD_M
		v = minf(v, maxf(0.0, float(pl.get("speed", 0.0)) + (dist - hold) * 0.8))
	if state in ["search", "leave", "off", "flee"] and is_finite(left):
		v = minf(v, sqrt(2.0 * 3.0 * maxf(0.0, left - 2.0)))
	if state == "off" and left < 3.0:
		v = 0.0
	# P2-1152: down the side arm to a stop on its stop line (the path's end)
	if state == "enter" and is_finite(left):
		v = minf(v, sqrt(2.0 * 3.0 * maxf(0.0, left - 0.5)))
		if left < 1.0:
			v = 0.0
	if v < 0.3 and absf(sp) < 0.5:
		# no pedal near a standstill: the parking hold (a brake here would reverse)
		stuck_t = 0.0
		return out
	var e := v - sp
	if e > 0.0:
		out.throttle = minf(1.0, e * 0.9 + 0.15)
	else:
		out.brake = minf(1.0, -e * 0.8) if sp > 0.3 else 0.0
	# wants to move and does not: reverse out
	if v > 2.0 and absf(sp) < 0.4:
		stuck_t += dt
		if stuck_t > STUCK_S:
			stuck_t = 0.0
			back_t = BACK_S
			unsticks += 1
			_back_steer = -out.steer
	elif absf(sp) > 1.0:
		stuck_t = 0.0
	return out


func snapshot() -> Dictionary:
	return {"state": state, "t": t, "close": close, "close_t": close_t, "lost_t": lost_t, "last_seen": last_seen,
		"last_vel": last_vel, "turned": turned, "pin_t": pin_t, "away_t": away_t, "cameo_t": cameo_t, "meet_t": meet_t,
		"mouth": mouth, "release_m": release_m}


func restore(s: Dictionary) -> void:
	state = str(s.get("state", state))
	t = float(s.get("t", 0.0))
	close = bool(s.get("close", false))
	close_t = float(s.get("close_t", 0.0))
	lost_t = float(s.get("lost_t", 0.0))
	last_seen = s.get("last_seen", Vector3.INF)
	last_vel = s.get("last_vel", Vector3.ZERO)
	turned = bool(s.get("turned", false))
	pin_t = float(s.get("pin_t", 0.0))
	away_t = float(s.get("away_t", 0.0))
	cameo_t = float(s.get("cameo_t", t))
	meet_t = float(s.get("meet_t", 0.0))
	mouth = s.get("mouth", Vector3.INF)
	release_m = float(s.get("release_m", -1.0))
	path = PackedVector3Array()
	route_t = INF
	stop_t = 0.0
	stuck_t = 0.0
	back_t = 0.0
	_seg = 1


# ---------------------------------------------------------------- the cameo's turn off


## The cameo's way off: from the point `at` on lane `lane_id` on to the end of the lane, through the first junction
## that offers a way out the mode may take off the player's way (a turn first, left first: the near side in Delhi;
## else straight on), and about `after_m` metres on past it.
## `lanes` answers piece(id) (game/world/systems/lanes.gd or a test double); `usable(piece) -> bool`; `avoid` are where
## the player is and will be (a turn whose way out passes within AVOID_M of it is skipped: the jeep goes on to the next
## junction, and takes it only at the last one when no other turn is there).
## {ids, points, turn (the junction path piece id, "" when none was found in `max_junctions`), turnDeg (compass
## degrees, negative left), junctions (the junction it turns off at, 1 the next one)}.
static func leave_path(lanes: Object, lane_id: String, at_i: int, at: Vector3, usable: Callable, after_m := 120.0, max_junctions := 3, avoid := PackedVector3Array()) -> Dictionary:
	var out := {"ids": PackedStringArray(), "points": PackedVector3Array([at]), "turn": "", "turnDeg": 0.0, "junctions": 0}
	var cur: Dictionary = lanes.piece(lane_id)
	if cur.is_empty():
		return out
	var pts: PackedVector3Array = cur.pts
	out.ids.append(lane_id)
	for i in range(clampi(at_i + 1, 0, pts.size()), pts.size()):
		out.points.append(pts[i])
	var junctions := 0
	var after := -1.0
	var guard := 0
	while guard < 40:
		guard += 1
		var nx: Array = (cur.get("next", []) as Array).filter(func(id: Variant) -> bool:
			var q: Dictionary = lanes.piece(str(id))
			return not q.is_empty() and usable.call(q))
		if nx.is_empty():
			break
		var pick := ""
		var at_junction := str(cur.get("kind", "lane")) == "lane" and nx.any(func(id: Variant) -> bool: return str(lanes.piece(str(id)).get("kind", "")) == "path")
		if at_junction and after < 0.0:
			# the lane ends in a junction: its paths are the ways out. Off the player's way (never theirs before the
			# last junction), a turn first (left first, the near side; the nearest to a square turn), else straight on.
			junctions += 1
			var best := ""
			var best_score := INF
			for id: Variant in nx:
				var q: Dictionary = lanes.piece(str(id))
				var turn := turn_of(cur, q)
				var score := absf(absf(turn) - PI / 2.0) + (0.0 if turn < 0.0 else 1.0)
				if absf(turn) < deg_to_rad(35.0):
					score += 3.0
				if _way_out_near(lanes, q, avoid):
					if junctions < max_junctions:
						continue
					score += 10.0
				if score < best_score:
					best_score = score
					best = str(id)
			if best != "":
				pick = best
				out.turn = best
				out.turnDeg = snappedf(rad_to_deg(turn_of(cur, lanes.piece(best))), 0.1)
				out.junctions = junctions
				after = 0.0
			else:
				# every way out is the player's: on behind them to the next junction
				var near := INF
				for id: Variant in nx:
					var d := INF
					for ap in avoid:
						d = minf(d, float(project(PackedVector3Array(lanes.piece(str(id)).pts), ap).off))
					if d < near:
						near = d
						pick = str(id)
		if pick == "":
			# straight on: the next piece with the least turn
			var best_t := INF
			for id: Variant in nx:
				var tq := absf(turn_of(cur, lanes.piece(str(id))))
				if tq < best_t:
					best_t = tq
					pick = str(id)
		cur = lanes.piece(pick)
		out.ids.append(pick)
		var qp: PackedVector3Array = cur.pts
		for p in qp:
			if (out.points as PackedVector3Array)[out.points.size() - 1].distance_to(p) > 0.05:
				out.points.append(p)
		if after >= 0.0 and str(cur.get("kind", "lane")) == "lane":
			after += float(cur.get("length", length_of(qp)))
			if after >= after_m:
				break
	return out


## True when the way out through junction path q (the second half of the path and the road after it: the shared
## mouth of the junction is left out) passes within AVOID_M of one of the points `ps` (where the player is and will be).
static func _way_out_near(lanes: Object, q: Dictionary, ps: PackedVector3Array) -> bool:
	if ps.is_empty():
		return false
	var qp: PackedVector3Array = q.get("pts", PackedVector3Array())
	var pts := PackedVector3Array()
	if qp.size() >= 2:
		pts.append(point_at(qp, length_of(qp) * 0.5))
		pts.append(qp[qp.size() - 1])
	for id: Variant in q.get("next", []):
		var n: Dictionary = lanes.piece(str(id))
		if not n.is_empty():
			pts.append_array(n.pts)
			break
	for p in ps:
		if float(project(pts, p).off) < AVOID_M:
			return true
	return false


## The turn from the end of piece a into piece b (compass radians, negative left).
static func turn_of(a: Dictionary, b: Dictionary) -> float:
	var pa: PackedVector3Array = a.get("pts", PackedVector3Array())
	var pb: PackedVector3Array = b.get("pts", PackedVector3Array())
	if pa.size() < 2 or pb.size() < 2:
		return 0.0
	return wrapf(compass(pb[pb.size() - 2], pb[pb.size() - 1]) - compass(pa[pa.size() - 2], pa[pa.size() - 1]), -PI, PI)


# ---------------------------------------------------------------- path maths


static func flat(a: Vector3, b: Vector3) -> float:
	return Vector2(a.x - b.x, a.z - b.z).length()


## The compass heading from a to b (0 north = -Z, east PI/2).
static func compass(a: Vector3, b: Vector3) -> float:
	return atan2(b.x - a.x, -(b.z - a.z))


static func length_of(pts: PackedVector3Array) -> float:
	var s := 0.0
	for i in range(1, pts.size()):
		s += flat(pts[i - 1], pts[i])
	return s


## The point nearest `p` on the path, searched from segment `seg` - 2 on: {s (metres along), off, seg}.
static func project(pts: PackedVector3Array, p: Vector3, seg := 1) -> Dictionary:
	var best := {"s": 0.0, "off": INF, "seg": 1}
	var acc := 0.0
	var lo := maxi(1, seg - 2)
	for i in range(1, pts.size()):
		var a := pts[i - 1]
		var b := pts[i]
		var ab := Vector2(b.x - a.x, b.z - a.z)
		var l := ab.length()
		if i >= lo:
			var k := 0.0 if l < 0.001 else clampf(Vector2(p.x - a.x, p.z - a.z).dot(ab) / (l * l), 0.0, 1.0)
			var q := Vector2(a.x, a.z) + ab * k
			var d := q.distance_to(Vector2(p.x, p.z))
			if d < float(best.off):
				best = {"s": acc + l * k, "off": d, "seg": i}
		acc += l
	return best


## The point `s` metres along the path (clamped to its ends).
static func point_at(pts: PackedVector3Array, s: float) -> Vector3:
	if pts.is_empty():
		return Vector3.ZERO
	var acc := 0.0
	for i in range(1, pts.size()):
		var l := flat(pts[i - 1], pts[i])
		if acc + l >= s and l > 0.0:
			return pts[i - 1].lerp(pts[i], clampf((s - acc) / l, 0.0, 1.0))
		acc += l
	return pts[pts.size() - 1]


## The path's compass heading `s` metres along.
static func heading_at(pts: PackedVector3Array, s: float) -> float:
	var acc := 0.0
	for i in range(1, pts.size()):
		var l := flat(pts[i - 1], pts[i])
		if acc + l >= s and l > 0.0:
			return compass(pts[i - 1], pts[i])
		acc += l
	return compass(pts[pts.size() - 2], pts[pts.size() - 1]) if pts.size() >= 2 else 0.0
