## The foot police of a wanted level (P2-1168, GAME.md "Police and wanted"; pillar "Filmi, never cheap"). A child of the
## wanted runtime (police/wanted_runtime.gd), stepped by it after the core's tick; numbers in game/data/wanted.json
## `foot`. Officers are fighters of kind officer (combat/fighter_pool.gd, the lathi) and think with the fighter brain.
## - Hostility (R-356): while on, every tick sets the brain's wanted level (brain.set_wanted): cops are hostile to the
##   player at level 1 and up, the lathi at 1 and 2, the pistol at 3 or once shot at (the brain's rule).
## - Dispatch: at level 1 and up the level's response.foot officers (2) come from the nearest post (the station pins of
##   wanted.json and any node in the group "police_post"). They are spawned spawnPathM (120 m) along the footpath graph
##   (game/ai/people_paths.gd, read only; the pool's graph) from the player toward the post, at a place over minAwayM
##   (60 m) away or out of the camera's sight. Off the graph (more than 30 m from any footpath) nobody is sent.
## - Travel: each officer jogs the graph (foot_route.gd) to the target (the player while a unit sees him, else the last
##   seen place) and runs the last runLastM; within that, seen, the brain takes over (it approaches, circles, swings
##   the lathi or holds an arrest). Out of sight at the last seen place it searches: it walks the footpaths to places
##   inside the search circle. The pool asks guide() for each officer's steer every tick (pool.guide).
## - In a no-combat zone the brain only follows (fighter_brain.gd quiet()) and the runtime counts no busted there.
## - Busted is the wanted core's count (an officer within 2 m while the player is stopped or down for 3 s); on it every
##   open arrest of the brain ends (brain.end_arrests, R-248) and the officers stand where they are. At level 0 they
##   walk back to where they came from and go once out of sight or past leaveM.
## - Barks (game/data/lines/barks.json kind officer, foot.barks) through Lines at bark priority, barkGapS apart: seen
##   (an officer first sees the player), arrest (an officer holds an arrest), busted, lost (sight lost). The whistle
##   (sound id foot.whistle, a placeholder until the file lands: GameEvents police:whistle) with the first sighting.
## Respect rule: police are people doing a job; the force and its uniform are invented (fighter_pool.gd KINDS).
extends Node

const Route := preload("res://police/foot_route.gd")
const Pool := preload("res://combat/fighter_pool.gd")
const Scan := preload("res://ai/people_scan.gd")
const LinesModel := preload("res://missions/lines_model.gd")
const Amb := preload("res://audio/ambience.gd")
const WALK_MS := 1.6

var runtime: Node = null
var on := true
var cfg: Dictionary = {}
var route := Route.new()
var _graph: RefCounted = null
## id -> {mode (travel, search, chase, hold, leave), pts, i, target, home, spawnT, reachedT, routeM, awayM, saw}
var officers := {}
var t := 0.0
var _last_spawn := -1000.0
var rng := RandomNumberGenerator.new()
var dispatches: Array[Dictionary] = []
var whistles := 0
var barks: Array[Dictionary] = []
var _last_bark := -1000.0
## Officer pistol shots by the level they were fired at.
var shots_by_level := {}
var watch := {"ticks": 0, "lane": 0, "worst": []}
var why := ""
var _was_seen := false
var _arresting := {}
var tick_us := 0
## The last spawn search: the goals and spots tried (the hook's read).
var tried: Array[Dictionary] = []


func setup(r: Node, rules: Dictionary) -> void:
	runtime = r
	cfg = rules.get("foot", {})
	name = "FootPolice"
	rng.seed = 1168


func _c(k: String, d: float) -> float:
	return float(cfg.get(k, d))


func pool() -> Node:
	return get_tree().get_first_node_in_group("fighter_pool") if is_inside_tree() else null


## Every officer of ours away; the counters stay (the scenario reads them over its parts).
func reset() -> void:
	var p := pool()
	for id: String in officers.keys():
		if p != null:
			p.despawn(id)
	officers.clear()
	_last_spawn = -1000.0
	_was_seen = false
	_arresting.clear()


func clear_counts() -> void:
	dispatches.clear()
	whistles = 0
	barks.clear()
	shots_by_level.clear()
	watch = {"ticks": 0, "lane": 0, "worst": []}


func set_on(v: bool) -> void:
	on = v
	if not v:
		reset()
		var p := pool()
		if p != null:
			p.brain.set_wanted(0)
			if p.guide == self:
				p.guide = null


# ---- the tick -----------------------------------------------------------------------------------------------------

## One sim tick after the core's: me is the runtime's player read ({feet, driving, ...}).
func step(dt: float, me: Dictionary, core: RefCounted) -> void:
	var t0 := Time.get_ticks_usec()
	_step(dt, me, core)
	tick_us = Time.get_ticks_usec() - t0


func _step(dt: float, me: Dictionary, core: RefCounted) -> void:
	t += dt
	if not on or runtime.host == null:
		return
	var p := pool()
	if p == null:
		if me.is_empty() or core.level() == 0:
			return
		var c: Node = get_tree().get_first_node_in_group("player")
		if c == null or c.get_parent() == null:
			return
		p = Pool.of(runtime.host, c.get_parent() as Node3D)
	p.guide = self
	# R-356: cops hostile at level 1 and up; none while a bust is pending (the arrest stays closed, R-248)
	p.brain.set_wanted(core.level() if core.outcome().is_empty() else 0)
	for id: String in officers.keys():
		if not p.actors.has(id) or not is_instance_valid(p.actors[id]):
			officers.erase(id)
	if me.is_empty():
		return
	var player := Vector2(me.feet.x, me.feet.z)
	var seen: bool = not runtime.seen_by.is_empty()
	if not core.outcome().is_empty():
		for id: String in officers:
			officers[id].mode = "hold"
	elif core.level() == 0:
		_leave(p, player)
	else:
		if not me.driving:
			_dispatch(p, me, core)
		for id: String in officers:
			_mode(p, id, player, seen, core)
		_talk(p, seen)
	_was_seen = seen and core.level() > 0
	_watch(p)


func _dispatch(p: Node, me: Dictionary, core: RefCounted) -> void:
	var want := int(core.response().get("foot", 0))
	var alive := 0
	for id: String in officers:
		var f: Object = runtime.host.core.fighter(id)
		if f != null and not str(f.phase) in ["down", "out"]:
			alive += 1
	if alive >= want or t - _last_spawn < (_c("respawnS", 20.0) if not officers.is_empty() else 2.0):
		return
	_ensure_graph(p)
	var feet: Vector3 = me.feet
	var at := Vector2(feet.x, feet.z)
	var post := _nearest_post(core, at)
	var spot := _spawn_spot(at, post, feet.y)
	if spot.is_empty():
		_last_spawn = t
		return
	_last_spawn = t
	var pts: PackedVector2Array = spot.pts
	for k in want - alive:
		var s := float(spot.m) + 2.0 * k
		var q := Route.along(pts, s)
		var ahead := Route.along(pts, s - 2.0)
		var h := atan2(ahead.x - q.x, -(ahead.y - q.y))
		var id: String = p.spawn("officer", q.x, q.y, h, "player")
		if id == "":
			continue
		var a: Node = p.actors[id]
		a.body.place(q.x, q.y, h, feet.y + 1.0)
		officers[id] = {"mode": "travel", "pts": PackedVector2Array(), "i": 0, "target": Vector2(INF, INF), "home": q,
			"spawnT": t, "reachedT": -1.0, "routeM": snappedf(s, 0.1), "awayM": snappedf(q.distance_to(at), 0.1),
			"saw": false, "repathT": -1000.0}
		dispatches.append({"id": id, "t": snappedf(t, 0.001), "post": post.get("id", ""), "routeM": snappedf(s, 0.1),
			"awayM": snappedf(q.distance_to(at), 0.1), "seenAtSpawn": spot.seen})


func _ensure_graph(p: Node) -> void:
	var g: RefCounted = p._graph()
	if g != _graph or route.nodes.is_empty():
		_graph = g
		route.build(g)


## The nearest post: {id, at (Vector2)}.
func _nearest_post(core: RefCounted, at: Vector2) -> Dictionary:
	var best := {}
	var best_d := INF
	for w: Dictionary in core.wakes:
		if str(w.kind) != "station":
			continue
		var q: Vector2 = core.world_of(w)
		if q.distance_to(at) < best_d:
			best_d = q.distance_to(at)
			best = {"id": str(w.id), "at": q}
	for n: Node in get_tree().get_nodes_in_group("police_post"):
		var n3 := n as Node3D
		if n3 != null and Vector2(n3.global_position.x, n3.global_position.z).distance_to(at) < best_d:
			best_d = Vector2(n3.global_position.x, n3.global_position.z).distance_to(at)
			best = {"id": str(n3.name), "at": Vector2(n3.global_position.x, n3.global_position.z)}
	return best


## Where the officers start: spawnPathM along the graph from the player toward the post (else toward any far node),
## over minAwayM away or out of sight. {pts (the route from the player), m, seen} or {} (why says why).
func _spawn_spot(at: Vector2, post: Dictionary, y: float) -> Dictionary:
	if int(route.nearest(at).path) < 0:
		why = "the player is off the footpath graph"
		return {}
	var goals: Array[Vector2] = []
	var far: Array[Vector2] = []
	for k: int in route.reachable(at):
		far.append(route.nodes[k].pos)
	if not post.is_empty():
		goals.append(_node_toward(at, post.at, far))
	far.sort_custom(func(a: Vector2, b: Vector2) -> bool:
		return a.distance_to(at) > b.distance_to(at))
	goals.append_array(far.slice(0, 6))
	var want := _c("spawnPathM", 120.0)
	var routes: Array[Dictionary] = []
	tried.clear()
	for g: Vector2 in goals:
		var r := route.route(at, g)
		tried.append({"goal": [snappedf(g.x, 0.1), snappedf(g.y, 0.1)], "ok": r.ok, "len": snappedf(float(r.len), 0.1), "why": r.why})
		if bool(r.ok):
			routes.append(r)
	# first a way the full spawnPathM long (toward the post first), then any
	for full: bool in [true, false]:
		for r: Dictionary in routes:
			if full and float(r.len) < want - 0.5:
				continue
			var m := minf(want, float(r.len))
			var q := Route.along(r.pts, m)
			var vis := visible(Vector3(q.x, y + 1.6, q.y))
			tried.append({"q": [snappedf(q.x, 0.1), snappedf(q.y, 0.1)], "away": snappedf(q.distance_to(at), 0.1), "vis": vis, "m": m})
			if q.distance_to(at) > _c("minAwayM", 60.0) or not vis:
				why = ""
				return {"pts": r.pts, "m": m, "seen": vis}
	why = "no start spot over %d m away or out of sight" % int(_c("minAwayM", 60.0))
	return {}


## Of the joined graph nodes `pts`, the one furthest toward `to` and nearest the line there (the post's way).
func _node_toward(at: Vector2, to: Vector2, pts: Array[Vector2]) -> Vector2:
	var dir := (to - at).normalized()
	var best := at
	var best_v := -INF
	for q: Vector2 in pts:
		var d: Vector2 = q - at
		var v := d.dot(dir) - absf(d.cross(dir)) * 2.0
		if v > best_v:
			best_v = v
			best = q
	return best


## Whether the camera sees a world point (inside its frustum with a clear ray).
func visible(p: Vector3) -> bool:
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if cam == null or not cam.is_position_in_frustum(p):
		return false
	var q := PhysicsRayQueryParameters3D.create(cam.global_position, p, 1)
	return cam.get_world_3d().direct_space_state.intersect_ray(q).is_empty()


func _body_at(p: Node, id: String) -> Vector2:
	var b: Node3D = p.actors[id].body
	return Vector2(b.global_position.x, b.global_position.z)


func _mode(p: Node, id: String, player: Vector2, seen: bool, core: RefCounted) -> void:
	var o: Dictionary = officers[id]
	var at := _body_at(p, id)
	var d := at.distance_to(player)
	if float(o.reachedT) < 0.0 and d <= _c("reachM", 2.0):
		o.reachedT = snappedf(t - float(o.spawnT), 0.001)
	if seen and d <= _c("runLastM", 25.0):
		o.mode = "chase"
		return
	var target: Vector2 = player if seen else runtime.last_seen_xz()
	if not seen and (o.mode == "search" or at.distance_to(target) <= 3.0):
		if o.mode != "search" or Route.left_from(o.pts, int(o.i)) < 1.5:
			o.mode = "search"
			_path_to(o, at, _wander(core, at))
		return
	o.mode = "travel"
	if (o.target as Vector2).distance_to(target) > _c("repathM", 6.0) or (o.pts as PackedVector2Array).is_empty() and t - float(o.repathT) > 1.0:
		_path_to(o, at, target)


func _path_to(o: Dictionary, at: Vector2, to: Vector2) -> void:
	var r := route.route(at, to)
	o.repathT = t
	o.target = to
	o.pts = r.pts if bool(r.ok) else PackedVector2Array()
	o.i = 0


## A footpath place inside the search circle, at least 10 m from `at` (the circle centre when none).
func _wander(core: RefCounted, at: Vector2) -> Vector2:
	var c: Dictionary = core.circle()
	var centre: Vector2 = core.world_of(c.centre) if not c.is_empty() and not (c.centre as Dictionary).is_empty() else runtime.last_seen_xz()
	var radius := float(c.get("radius", 100.0))
	var picks: Array[Vector2] = []
	for nd: Dictionary in route.nodes:
		var q: Vector2 = nd.pos
		if q.distance_to(centre) <= radius and q.distance_to(at) >= 10.0:
			picks.append(q)
	return picks[rng.randi_range(0, picks.size() - 1)] if not picks.is_empty() else centre


func _leave(p: Node, player: Vector2) -> void:
	for id: String in officers.keys():
		var o: Dictionary = officers[id]
		var at := _body_at(p, id)
		if o.mode != "leave":
			o.mode = "leave"
			_path_to(o, at, o.home)
		var b: Node3D = p.actors[id].body
		var far: bool = at.distance_to(player) > _c("leaveM", 60.0)
		if far or (at.distance_to(player) > 20.0 and not visible(b.global_position + Vector3.UP * 1.6)):
			p.despawn(id)
			officers.erase(id)


## The pool's question each tick (fighter_pool.gd think): [steer, face] for an officer of ours, or null (the brain's).
func guide(id: String, body: Node3D, steer: Vector2, face: Vector2, _state: String) -> Variant:
	if not on or not officers.has(id):
		return null
	var o: Dictionary = officers[id]
	var at := Vector2(body.global_position.x, body.global_position.z)
	match str(o.mode):
		"chase":
			return null
		"hold":
			return [Vector2.ZERO, face]
	var pts: PackedVector2Array = o.pts
	if pts.size() < 2:
		return [Vector2.ZERO, face] if o.mode != "travel" else null
	o.i = Route.follow(pts, at, int(o.i))
	var left := Route.left_from(pts, int(o.i)) + at.distance_to(pts[int(o.i)])
	var speed := WALK_MS
	match str(o.mode):
		"travel":
			speed = _c("runMS", 3.8) if left <= _c("runLastM", 25.0) else _c("jogMS", 3.0)
		"search":
			speed = _c("searchMS", 2.2)
	if left < 0.6:
		return [Vector2.ZERO, face]
	var dir := Route.carrot(pts, at, int(o.i), _c("carrotM", 3.0))
	return [dir * speed, dir]


# ---- talk ---------------------------------------------------------------------------------------------------------

func _talk(p: Node, seen: bool) -> void:
	for id: String in officers:
		var o: Dictionary = officers[id]
		var sees: bool = runtime.seen_by.has(id)
		if sees and not bool(o.saw):
			o.saw = true
			if t - float(o.get("whistleT", -1000.0)) >= _c("whistleGapS", 10.0):
				o.whistleT = t
				_whistle(p, id)
			bark("seen")
		var m: Object = p.brain.mind(id)
		var arresting: bool = m != null and bool(m.arresting)
		if arresting and not bool(_arresting.get(id, false)):
			bark("arrest")
		_arresting[id] = arresting
	if _was_seen and not seen and not officers.is_empty():
		bark("lost")
		for id: String in officers:
			officers[id].saw = false


func _whistle(p: Node, id: String) -> void:
	whistles += 1
	var sid := str(cfg.get("whistle", "sfx_police_whistle"))
	var body: Node3D = p.actors[id].body
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event("police:whistle", {"id": id, "sound": sid})
	var s: AudioStream = Amb.delivered(sid)
	if s != null:
		var pl := AudioStreamPlayer3D.new()
		pl.stream = s
		body.add_child(pl)
		pl.play()
		pl.finished.connect(pl.queue_free)


## A bark of a kind of foot.barks, at most one per barkGapS (the busted line always).
func bark(kind: String) -> void:
	if kind != "busted" and t - _last_bark < _c("barkGapS", 4.0):
		return
	var ids: Array = (cfg.get("barks", {}) as Dictionary).get(kind, [])
	if ids.is_empty():
		return
	var line := str(ids[rng.randi_range(0, ids.size() - 1)])
	_last_bark = t
	barks.append({"kind": kind, "line": line, "t": snappedf(t, 0.001)})
	while barks.size() > 24:
		barks.pop_front()
	var lines := get_node_or_null("/root/Lines")
	if lines != null:
		lines.say("barks", [line], LinesModel.BARK)


## The wanted core's busted: every open arrest ends, the officers hold, the busted bark.
func on_busted() -> void:
	var p := pool()
	if p != null:
		p.brain.end_arrests()
	for id: String in officers:
		officers[id].mode = "hold"
	bark("busted")


func on_officer_shot(level: int) -> void:
	shots_by_level[level] = int(shots_by_level.get(level, 0)) + 1


# ---- checks -------------------------------------------------------------------------------------------------------

## Per tick: an officer of ours on a live lane (people_scan.gd lane_at) outside a crossing path of the graph.
func _watch(p: Node) -> void:
	if officers.is_empty():
		return
	watch.ticks = int(watch.ticks) + 1
	var ws: Node = get_tree().get_first_node_in_group("world_stream")
	var lanes: RefCounted = ws.get("lanes") if ws != null else null
	if lanes == null:
		return
	for id: String in officers:
		var b: Node3D = p.actors[id].body
		var q := b.global_position
		var lane := Scan.lane_at(lanes, q.x, q.y, q.z)
		if lane != "" and not _on_crossing(p, Vector2(q.x, q.z)):
			watch.lane = int(watch.lane) + 1
			if (watch.worst as Array).size() < 12:
				(watch.worst as Array).append({"id": id, "lane": lane, "t": snappedf(t, 0.01), "pos": [snappedf(q.x, 0.01), snappedf(q.z, 0.01)]})
			return


func _on_crossing(p: Node, at: Vector2) -> bool:
	if _graph == null:
		return false
	for i in _graph.paths.size():
		if not ":cross" in str(p.path_names[i]):
			continue
		var pr: Dictionary = _graph.project(i, at.x, at.y)
		if float(pr.d_end) <= 0.5 and absf(float(pr.lat)) <= float(_graph.paths[i].half) + 0.3:
			return true
	return false


func info() -> Dictionary:
	var p := pool()
	var os := {}
	for id: String in officers:
		var o: Dictionary = officers[id]
		var e := {"mode": o.mode, "spawnT": snappedf(float(o.spawnT), 0.001), "reachedT": o.reachedT, "routeM": o.routeM,
			"awayM": o.awayM, "left": snappedf(Route.left_from(o.pts, int(o.i)), 0.1)}
		if p != null and p.actors.has(id):
			var at := _body_at(p, id)
			e["pos"] = [snappedf(at.x, 0.01), snappedf(at.y, 0.01)]
			e["brain"] = p.brain.state(id).get("state", "")
			e["weapon"] = p.brain.state(id).get("weapon", "")
		os[id] = e
	return {"on": on, "t": snappedf(t, 0.001), "officers": os, "dispatches": dispatches.duplicate(true), "why": why,
		"whistles": whistles, "barks": barks.duplicate(true), "shotsByLevel": shots_by_level.duplicate(),
		"watch": watch.duplicate(true), "poolWatch": p.watch.duplicate(true) if p != null else {},
		"graphNodes": route.nodes.size(), "tickUs": tick_us,
		"tried": tried.duplicate(true)}
