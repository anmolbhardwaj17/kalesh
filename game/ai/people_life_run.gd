## The running part of the crowd's playback life (P2-730; the rules and the pure maths are game/ai/people_life.gd).
## One per people.gd, stepped from its awake tick: a slice of GAZE_SLICE people a tick gets its idle cycle and its head
## layer looked at, the vehicles round the camera are read every TRAFFIC_EVERY_S (traffic and parked bodies are boxes on
## physics layer 2, ai/traffic_solid.gd; a moving one changed place since the last read). people('life') prints the
## numbers (numbers()).
extends RefCounted

const Life := preload("res://ai/people_life.gd")
## How far a sitting clip's own seat may be off the seat (people.gd SEAT_TOL).
const SEAT_TOL := 0.09
## Head turns under this (radians) count as looking ahead in the numbers.
const TURNED := 0.17

var time := 0.0
var switches := 0
## "<from>><to>" -> clip changes made with that blend.
var transitions := {}
var gaze_us := PackedInt32Array()
var _rng := RandomNumberGenerator.new()
var _ids: Array = []
var _at := 0
var _traffic: Array[Vector3] = []
var _seen := {}
var _traffic_t := 0.0


func reset(seed: int) -> void:
	time = 0.0
	switches = 0
	transitions.clear()
	gaze_us.clear()
	_rng.seed = seed
	_ids.clear()
	_at = 0
	_traffic.clear()
	_seen.clear()
	_traffic_t = 0.0


## A draw 0..1 of the life's own generator (people.gd keeps its own sequence unchanged).
func draw() -> float:
	return _rng.randf()


## Plays `clip` on person `id`, fading from its clip over the transition's own time.
func play(pp: Node, id: int, clip: String, rate: float, from_kind: String, to_kind: String) -> void:
	var key := "%s>%s" % [from_kind, to_kind]
	transitions[key] = int(transitions.get(key, 0)) + 1
	pp.bodies.play(id, clip, rate, NAN, Life.blend_s(from_kind, to_kind))


## A standing or sitting person's idle cycle (people.gd _add_stander): the clips its pose cycles through and when the
## next change comes. A sitter cycles only the sits whose seat fits its seat.
func start_cycle(pp: Node, p: Dictionary, seat: float) -> void:
	var body := str(p.body)
	var pose := str(p.pose)
	var list: Array[String] = []
	if pose == "sit":
		var rest := float(pp.bodies.bodies[body].rest_height)
		for c in pp.bodies.clips_of(body, "sit", ["sit"]):
			var k: Dictionary = pp.bodies.clip(body, c)
			if absf(float(k.seat) * float(p.height) / rest - seat) <= SEAT_TOL:
				list.append(c)
	elif Life.CYCLE_TAGS.has(pose):
		list = pp.bodies.clips_of(body, "stand", Life.CYCLE_TAGS[pose])
	if not list.has(str(p.clip)):
		list.append(str(p.clip))
	p["cycle"] = list
	p["played"] = {str(p.clip): true}
	p["next_idle"] = time + Life.idle_dwell(float(pp.bodies.clip(body, str(p.clip)).get("len", 8.0)), _rng.randf()) * _rng.randf_range(0.3, 1.0)
	p["last_switch"] = time


func tick(pp: Node, dt: float, focus: Vector3) -> void:
	time += dt
	var t0 := Time.get_ticks_usec()
	_traffic_t -= dt
	if _traffic_t <= 0.0:
		_traffic_t = Life.TRAFFIC_EVERY_S
		_read_traffic(pp, focus)
	if _at >= _ids.size():
		_ids = pp.people.keys()
		_at = 0
	var player := pp.get_tree().get_first_node_in_group("player") as Node3D
	var ppos := player.global_position if player != null else Vector3(INF, 0, INF)
	var n := mini(Life.GAZE_SLICE, _ids.size() - _at)
	for i in n:
		var id: int = _ids[_at + i]
		var p: Dictionary = pp.people.get(id, {})
		if p.is_empty():
			continue
		if str(p.kind) == "stand":
			_cycle(pp, id, p)
		_gaze(pp, id, p, focus, ppos)
	_at += n
	if gaze_us.size() >= 240:
		gaze_us.remove_at(0)
	gaze_us.append(Time.get_ticks_usec() - t0)


func _cycle(pp: Node, id: int, p: Dictionary) -> void:
	var list: Array = p.get("cycle", [])
	if list.size() < 2 or time < float(p.get("next_idle", INF)):
		return
	var nxt := Life.next_idle(list, str(p.clip), _rng.randf())
	var kind := "sit" if str(p.pose) == "sit" else "stand"
	play(pp, id, nxt, _rng.randf_range(0.94, 1.05), kind, kind)
	p.clip = nxt
	(p.played as Dictionary)[nxt] = true
	p.next_idle = time + Life.idle_dwell(float(pp.bodies.clip(str(p.body), nxt).get("len", 8.0)), _rng.randf())
	p.last_switch = time
	switches += 1


func _heading(pp: Node, p: Dictionary) -> float:
	if str(p.kind) == "walk":
		return pp.walk.w_head[int(p.walker)]
	return float(p.get("heading", 0.0))


func _gaze(pp: Node, id: int, p: Dictionary, focus: Vector3, ppos: Vector3) -> void:
	var pos: Vector3 = p.pos
	var gz := float(p.get("gz", 0.0))
	if pos.distance_squared_to(focus) > Life.GAZE_M * Life.GAZE_M:
		if gz != 0.0:
			_turn(pp, id, p, 0.0, "")
		return
	# the player coming within reach takes the eye at once (not one in five, who keep to their business)
	var heading := _heading(pp, p)
	if str(p.get("gk", "")) != "player" and (id * 7919) % 5 != 0 and Vector2(ppos.x - pos.x, ppos.z - pos.z).length() < Life.PLAYER_M:
		var yp := Life.yaw_to(pos, heading, ppos)
		if not is_nan(yp):
			_turn(pp, id, p, yp, "player")
			p.gaze_until = time + _rng.randf_range(Life.HOLD_S.x, Life.HOLD_S.y)
			return
	if time < float(p.get("gaze_until", 0.0)):
		# a held look follows its target as the person or the target moves (the turn's own ease smooths it)
		if str(p.get("gk", "")) == "player":
			var y := Life.yaw_to(pos, heading, ppos)
			_turn(pp, id, p, 0.0 if is_nan(y) else y, "player" if not is_nan(y) else "")
		return
	if gz != 0.0 and _rng.randf() < 0.6:
		_turn(pp, id, p, 0.0, "")
		p.gaze_until = time + _rng.randf_range(Life.REST_S.x, Life.REST_S.y)
		return
	var cands: Array = []
	cands.append({"pos": ppos, "kind": "player", "w": 3.0})
	for v in _traffic:
		cands.append({"pos": v, "kind": "traffic", "w": 1.6})
	if str(p.kind) == "stand":
		var talker := _talker(pp, id, p)
		if talker != Vector3.INF:
			cands.append({"pos": talker, "kind": "talker", "w": 1.2})
	var g := Life.pick_gaze(pos, heading, cands)
	# not everyone looks at everything: a third keep their own business unless it is the player close by
	if g.is_empty() or (str(g.kind) != "player" and _rng.randf() < 0.33):
		if gz != 0.0:
			_turn(pp, id, p, 0.0, "")
		p.gaze_until = time + _rng.randf_range(Life.REST_S.x, Life.REST_S.y)
		return
	_turn(pp, id, p, float(g.yaw), str(g.kind))
	p.gaze_until = time + _rng.randf_range(Life.HOLD_S.x, Life.HOLD_S.y)


func _turn(pp: Node, id: int, p: Dictionary, yaw: float, kind: String) -> void:
	var gz := float(p.get("gz", 0.0))
	p.gk = kind
	if absf(yaw - gz) < 0.05:
		return
	p.gz = yaw
	pp.bodies.gaze(id, yaw, Life.turn_s(yaw - gz))


## The place of another person of `p`'s group who is talking (a listener looks at the talker, a talker at another),
## Vector3.INF when there is none.
func _talker(pp: Node, id: int, p: Dictionary) -> Vector3:
	if int(p.get("of", 1)) < 2:
		return Vector3.INF
	var st: Dictionary = pp.stands[int(p.stand)]
	var mine: Dictionary = st.slots[int(p.slot)]
	var best := Vector3.INF
	for sl: Dictionary in st.slots:
		var o := int(sl.person)
		if o < 0 or o == id or int(sl.group) != int(mine.group):
			continue
		best = sl.pos
		if str(sl.pose) == "talk":
			return best
	return best


func _read_traffic(pp: Node, focus: Vector3) -> void:
	_traffic.clear()
	var world: World3D = pp.get_world_3d()
	if world == null:
		return
	var q := PhysicsShapeQueryParameters3D.new()
	var sh := SphereShape3D.new()
	sh.radius = Life.GAZE_M + Life.TRAFFIC_M
	q.shape = sh
	q.transform = Transform3D(Basis.IDENTITY, focus)
	q.collision_mask = 2
	q.collide_with_areas = false
	var hits: Array[Dictionary] = world.direct_space_state.intersect_shape(q, 96)
	var seen := {}
	for h: Dictionary in hits:
		# a moving traffic body is a kinematic box with no node (ai/traffic_solid.gd); a parked tile's is static
		var rid: RID = h.rid
		if PhysicsServer3D.body_get_mode(rid) != PhysicsServer3D.BODY_MODE_KINEMATIC:
			continue
		var at: Vector3 = (PhysicsServer3D.body_get_state(rid, PhysicsServer3D.BODY_STATE_TRANSFORM) as Transform3D).origin
		var key := rid.get_id()
		seen[key] = at
		var was: Variant = _seen.get(key, null)
		if was != null and (was as Vector3).distance_to(at) > 0.4 * Life.TRAFFIC_EVERY_S:
			_traffic.append(at)
	_seen = seen


## people('life'): {walk: {cruising, speed {min, max, median}, rate, clips, outSpeed, outRate}, idle: {standers,
## switches, eligible (a cycle of 2 or more), cycled (played 2 or more), longestS, walkerIdles}, blends, transitions,
## gaze (with `gaze`): {near, turned (10 deg or more), byTarget (aimed at, any angle), maxDeg, us}}.
func numbers(pp: Node, with_gaze: bool, focus: Vector3) -> Dictionary:
	var speeds: Array[float] = []
	var rates: Array[float] = []
	var clips := {}
	var out_s := 0
	var out_r := 0
	var standers := 0
	var eligible := 0
	var cycled := 0
	var longest := 0.0
	var widles := {}
	var near := 0
	var turned := 0
	var by := {}
	var max_deg := 0.0
	for id: int in pp.people:
		var p: Dictionary = pp.people[id]
		if str(p.kind) == "walk":
			var s := float(p.get("cruise", 0.0))
			var r := float(p.get("cruise_rate", 0.0))
			speeds.append(s)
			rates.append(r)
			clips[str(p.walk_clip)] = int(clips.get(str(p.walk_clip), 0)) + 1
			if s < Life.STROLL.x - 0.001 or s > Life.STROLL.y + 0.001:
				out_s += 1
			if r < Life.RATE.x - 0.001 or r > Life.RATE.y + 0.001:
				out_r += 1
			for c: String in p.get("idles", []):
				widles[c] = int(widles.get(c, 0)) + 1
		else:
			standers += 1
			if (p.get("cycle", []) as Array).size() >= 2:
				eligible += 1
				if (p.get("played", {}) as Dictionary).size() >= 2:
					cycled += 1
				longest = maxf(longest, time - float(p.get("last_switch", 0.0)))
		if with_gaze and (p.pos as Vector3).distance_to(focus) <= Life.GAZE_M:
			near += 1
			var gz := float(p.get("gz", 0.0))
			var k := str(p.get("gk", ""))
			if k != "":
				by[k] = int(by.get(k, 0)) + 1
			if absf(gz) >= TURNED:
				turned += 1
				max_deg = maxf(max_deg, rad_to_deg(absf(gz)))
	speeds.sort()
	rates.sort()
	var out := {"walk": {"cruising": speeds.size(), "speed": _span(speeds), "rate": _span(rates), "clips": clips, "outSpeed": out_s, "outRate": out_r},
		"idle": {"standers": standers, "switches": switches, "eligible": eligible, "cycled": cycled, "longestS": snappedf(longest, 0.1), "walkerIdles": widles},
		"blends": Life.BLEND, "transitions": transitions, "stillToIdleS": Life.STILL_TO_IDLE_S}
	if with_gaze:
		var us := 0
		for u in gaze_us:
			us += u
		out["gaze"] = {"near": near, "turned": turned, "byTarget": by, "maxDeg": snappedf(max_deg, 0.1), "us": us / maxi(1, gaze_us.size()), "traffic": _traffic.size()}
	return out


static func _span(a: Array[float]) -> Dictionary:
	if a.is_empty():
		return {"min": 0, "max": 0, "median": 0}
	return {"min": snappedf(a[0], 0.01), "max": snappedf(a[a.size() - 1], 0.01), "median": snappedf(a[a.size() / 2], 0.01)}
