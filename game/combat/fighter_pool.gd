## The enemy fighters in the city (P2-1163, GAME.md "Combat and on foot"): one fighter brain (combat/fighter_brain.gd)
## and a small pool of bodies (combat/fighter_actor.gd) on the scene's combat host (combat_host.gd). Kinds:
##   thug      fists, 100 health, staggers, can be taken down (brain kind melee_thug)
##   officer   the lathi (brain kind foot_cop: hostile at wanted 1 and up or once hit; police/foot_police.gd sends them
##             and steers them on the footpaths through `guide`, P2-1168)
##   suspect   flees its target on foot and fights when cornered (brain kind suspect)
## The host calls think() each step after the core's tick: every body the host knows is placed into the brain (the
## player too: an unplaced brain idles), the brain thinks (it presses, the host strikes at each move's contact tick),
## then each body gets its steer and facing. A fleeing fighter runs the footpath graph (game/data/people/zones.json
## paths in a game/ai/people_paths.gd graph, read only): it takes the nearest path, runs along it away from its threat
## toward a point CARROT_M ahead, and at a path's end takes the joined path that leads furthest away; off the graph it
## runs straight away. routes[id] keeps the metres of footpath covered, the paths taken and the ticks to 100 m.
## Numbers for the checks: max_attackers (the most fighters in the attack state against one target in a tick) and its
## per tick histogram; watch (when watching: ticks with a fighter's capsule inside the world or a vehicle, or its feet
## under the ground). One per host, in the group "fighter_pool"; of(host, world) finds or makes it.
extends Node

const Brain := preload("res://combat/fighter_brain.gd")
const Actor := preload("res://combat/fighter_actor.gd")
const Paths := preload("res://ai/people_paths.gd")
const OnFoot := preload("res://characters/on_foot.gd")
const ZONES := "res://data/people/zones.json"
## Game kinds: the brain's kind, the lead body that stands in and its role tint.
const KINDS := {
	"thug": {"brain": "melee_thug", "look": "danny", "tint": Color(0.55, 0.5, 0.47)},
	"officer": {"brain": "foot_cop", "look": "bittu", "tint": Color(0.92, 0.86, 0.66)},
	"suspect": {"brain": "suspect", "look": "danny", "tint": Color(0.5, 0.62, 0.8)},
}
## How far ahead along its path a fleeing body steers (m); how far off a path's line a body may be to take it (m).
const CARROT_M := 3.0
const PATH_NEAR_M := 4.0
## Feet this far under the ground's top count as under the ground (m).
const UNDER_M := 0.1

var host: Node
var world: Node3D
var brain: Brain
var seed_value := 0
## id -> fighter_actor.gd
var actors := {}
var graph: Paths = null
## Path index -> "<zone>:<path id>".
var path_names: Array[String] = []
## id -> {path, s, dir, metres, startTick, at100, paths, off}
var routes := {}
var max_attackers := 0
## attackers in a tick -> ticks
var attack_hist := {}
var ticks := 0
var think_us := 0
var _us_sum := 0
var watching := false
## P2-1168: an Object with guide(id, body, steer, face, state) -> [steer, face] or null, asked for each officer's steer
## after the brain's (the foot police, police/foot_police.gd, walk the footpaths and search).
var guide: Object = null
var watch := {}
var _n := 0


static func of(h: Node, w: Node3D) -> Node:
	var p: Node = h.get_tree().get_first_node_in_group("fighter_pool") if h.is_inside_tree() else null
	if p != null:
		return p
	p = load("res://combat/fighter_pool.gd").new()
	p.setup(h, w)
	return p


func setup(h: Node, w: Node3D) -> void:
	host = h
	world = w
	name = "FighterPool"
	w.add_child(self)
	add_to_group("fighter_pool")
	reset(0)
	host.thinkers.append(self)
	watch_reset()


func _exit_tree() -> void:
	if host != null and is_instance_valid(host):
		host.thinkers.erase(self)


## Takes every fighter away and starts a new brain with this seed (same seed, same places: the same fight).
func reset(seed_v: int) -> void:
	for id: String in actors.keys():
		despawn(id)
	seed_value = seed_v
	brain = Brain.new(host.core, seed_v)
	brain.strikes = false
	brain._seen = host.core.events.size()
	routes.clear()
	max_attackers = 0
	attack_hist.clear()
	ticks = 0
	_us_sum = 0
	_n = 0


## A fighter of `kind` at x, z (world metres) facing heading (compass radians) after `target`; its id.
func spawn(kind: String, x: float, z: float, heading: float, target: String = "player", id: String = "") -> String:
	var row: Dictionary = KINDS.get(kind, {})
	if row.is_empty():
		return ""
	if id == "":
		id = "%s_%d" % [kind, _n]
	_n += 1
	brain.add(id, str(row.brain), target)
	var a: Node = Actor.new()
	a.setup(self, id, kind, world, x, z, heading, str(row.look), row.tint)
	actors[id] = a
	return id


func despawn(id: String) -> void:
	var a: Node = actors.get(id)
	if a != null and is_instance_valid(a):
		a.remove()
	actors.erase(id)
	routes.erase(id)
	if brain != null:
		brain.minds.erase(id)
		brain.pos.erase(id)
		for t: String in brain.tokens:
			(brain.tokens[t] as Array).erase(id)


# ---- the tick ------------------------------------------------------------------------------------------------------

func think(_dt: float) -> void:
	var t0 := Time.get_ticks_usec()
	for id: String in host.bodies:
		var b: Node3D = host.body(id)
		if b != null:
			brain.place(id, b.global_position.x, b.global_position.z)
	brain.tick()
	var by_target := {}
	for id: String in actors:
		var m: Object = brain.mind(id)
		if m != null and m.state == "attack":
			by_target[m.target] = int(by_target.get(m.target, 0)) + 1
	var n := 0
	for k: String in by_target:
		n = maxi(n, int(by_target[k]))
	max_attackers = maxi(max_attackers, n)
	attack_hist[n] = int(attack_hist.get(n, 0)) + 1
	ticks += 1
	for id: String in actors:
		var a: Node = actors[id]
		var m: Object = brain.mind(id)
		if m == null or not is_instance_valid(a):
			continue
		var steer := brain.steer(id)
		var face := brain.face(id)
		if m.state == "flee" and steer.length() > 0.01:
			steer = _route(id, a.body, steer)
			face = steer
		elif routes.has(id):
			routes[id]["done"] = true
		if guide != null and is_instance_valid(guide) and str(a.kind) == "officer":
			var g: Variant = guide.guide(id, a.body, steer, face, str(m.state))
			if g is Array:
				steer = g[0]
				face = g[1]
		a.drive(steer, face, str(m.state))
	if watching:
		_watch()
	think_us = Time.get_ticks_usec() - t0
	_us_sum += think_us


# ---- the footpath graph -------------------------------------------------------------------------------------------

## The footpath graph of every people zone (built once, on the first flight).
func _graph() -> Paths:
	if graph != null:
		return graph
	graph = Paths.new()
	var f := FileAccess.open(ZONES, FileAccess.READ)
	var d: Variant = JSON.parse_string(f.get_as_text()) if f != null else null
	if not d is Dictionary:
		return graph
	var off := Vector2.ZERO
	var ws: Node = get_tree().get_first_node_in_group("world_stream") if is_inside_tree() else null
	if ws != null and ws.get("index") != null:
		var o: Array = ws.index.raw.get("offset", [0.0, 0.0])
		off = Vector2(float(o[0]), float(o[1]))
	for zid: String in (d.get("zones", {}) as Dictionary):
		for p: Dictionary in d.zones[zid].get("paths", []):
			var pts := PackedVector3Array()
			for q: Variant in p.get("pts_km", []):
				pts.append(Vector3(float(q[0]) * 1000.0 + off.x, 0.0, -float(q[1]) * 1000.0 + off.y))
			if pts.size() >= 2:
				graph.add_path(str(p.id), pts, float(p.get("half", 1.0)))
				path_names.append("%s:%s" % [zid, p.id])
	graph.link(1.5)
	return graph


## A path of the graph by "<zone>:<path id>" (-1 when none).
func path_index(name_id: String) -> int:
	_graph()
	return path_names.find(name_id)


## The steer of a fleeing body along the footpaths, at the brain's flight speed (`away` is the brain's straight flight).
func _route(id: String, b: Node3D, away: Vector2) -> Vector2:
	var g := _graph()
	var at := Vector2(b.global_position.x, b.global_position.z)
	var r: Dictionary = routes.get(id, {})
	if r.is_empty() or bool(r.get("done", false)):
		var best := -1
		var best_d := INF
		var best_s := 0.0
		for i in g.paths.size():
			var pr := g.project(i, at.x, at.y)
			var off := absf(float(pr.lat)) + float(pr.d_end)
			if float(pr.d_end) <= 0.5 and absf(float(pr.lat)) <= float(g.paths[i].half) + PATH_NEAR_M and off < best_d:
				best_d = off
				best = i
				best_s = float(pr.s)
		r = {"path": best, "s": best_s, "dir": 1.0, "metres": 0.0, "startTick": host.core.tick_now, "at100": -1,
			"paths": [], "off": best < 0}
		if best >= 0:
			r.dir = 1.0 if g.tangent(best, best_s).dot(away) >= 0.0 else -1.0
			(r.paths as Array).append(path_names[best])
		routes[id] = r
	if bool(r.off):
		return away
	var pi := int(r.path)
	var pr := g.project(pi, at.x, at.y)
	var ds := float(pr.s) - float(r.s)
	if ds * float(r.dir) > 0.0:
		r.metres = float(r.metres) + absf(ds)
	r.s = float(pr.s)
	if int(r.at100) < 0 and float(r.metres) >= 100.0:
		r.at100 = host.core.tick_now - int(r.startTick)
	var length := float(g.paths[pi].len)
	var left := length - float(r.s) if float(r.dir) > 0.0 else float(r.s)
	if left < 1.0 and not _next_path(r, away):
		r.off = true
		return away
	pi = int(r.path)
	var half := float(g.paths[pi].half)
	var lat := clampf(float(g.project(pi, at.x, at.y).lat), -maxf(0.0, half - 0.4), maxf(0.0, half - 0.4))
	var s_to := clampf(float(r.s) + float(r.dir) * CARROT_M, 0.0, float(g.paths[pi].len))
	var p := g.point(pi, s_to, lat)
	var to := Vector2(p.x - at.x, p.z - at.y)
	return to.normalized() * away.length() if to.length() > 0.05 else away


## At a path's end: the joined path whose way on leads furthest away (false at an end that joins nothing).
func _next_path(r: Dictionary, away: Vector2) -> bool:
	var g := graph
	var end := 1 if float(r.dir) > 0.0 else 0
	var best: Dictionary = {}
	var best_dot := -INF
	for j: Dictionary in g.paths[int(r.path)].ends[end]:
		var q := int(j.path)
		var s0 := 0.0 if int(j.end) == 0 else (float(g.paths[q].len) if int(j.end) == 1 else float(j.s))
		for dir: float in ([1.0] if int(j.end) == 0 else ([-1.0] if int(j.end) == 1 else [1.0, -1.0])):
			var dot := g.tangent(q, s0).dot(away) * dir
			if dot > best_dot:
				best_dot = dot
				best = {"path": q, "s": s0, "dir": dir}
	if best.is_empty():
		return false
	r.path = best.path
	r.s = best.s
	r.dir = best.dir
	(r.paths as Array).append(path_names[int(best.path)])
	return true


# ---- checks -------------------------------------------------------------------------------------------------------

func watch_reset() -> void:
	watch = {"ticks": 0, "inside": 0, "under": 0, "worst": []}


## One tick of the body checks: each fighter's capsule (1 cm thinner) against the world and vehicles, and a ray from
## its waist down: ground over its feet by more than UNDER_M is feet under the ground.
func _watch() -> void:
	watch.ticks = int(watch.ticks) + 1
	var space := world.get_world_3d().direct_space_state
	var bad_in := false
	var bad_under := false
	for id: String in actors:
		var b: CharacterBody3D = actors[id].body
		if not is_instance_valid(b):
			continue
		var q := PhysicsShapeQueryParameters3D.new()
		var cap := CapsuleShape3D.new()
		cap.radius = OnFoot.RADIUS - 0.01
		cap.height = OnFoot.HEIGHT - 0.04
		q.shape = cap
		q.collision_mask = 3
		q.exclude = [b.get_rid()]
		q.transform = Transform3D(Basis.IDENTITY, b.global_position + Vector3.UP * (OnFoot.HEIGHT * 0.5 + 0.02))
		var feet := b.global_position
		var inside := not space.intersect_shape(q, 1).is_empty()
		var ray := PhysicsRayQueryParameters3D.create(feet + Vector3.UP * 0.6, feet + Vector3.DOWN * 1.5, 1, [b.get_rid()])
		var hit := space.intersect_ray(ray)
		var under := not hit.is_empty() and float((hit.position as Vector3).y) > feet.y + UNDER_M
		if inside or under:
			bad_in = bad_in or inside
			bad_under = bad_under or under
			if (watch.worst as Array).size() < 12:
				(watch.worst as Array).append({"id": id, "tick": host.core.tick_now, "inside": inside, "under": under,
					"pos": [snappedf(feet.x, 0.01), snappedf(feet.y, 0.01), snappedf(feet.z, 0.01)]})
	if bad_in:
		watch.inside = int(watch.inside) + 1
	if bad_under:
		watch.under = int(watch.under) + 1


func info() -> Dictionary:
	var out := {"seed": seed_value, "ticks": ticks, "maxAttackers": max_attackers, "attackHist": attack_hist.duplicate(),
		"thinkUs": think_us, "thinkUsMean": snappedf(float(_us_sum) / maxf(1.0, ticks), 0.1), "watch": watch.duplicate(true),
		"fighters": {}, "routes": {}}
	for id: String in actors:
		if is_instance_valid(actors[id]):
			out.fighters[id] = actors[id].info()
	for id: String in routes:
		var r: Dictionary = routes[id]
		out.routes[id] = {"metres": snappedf(float(r.metres), 0.01), "ticks": host.core.tick_now - int(r.startTick),
			"at100": int(r.at100), "paths": (r.paths as Array).duplicate(), "off": bool(r.off), "done": bool(r.get("done", false))}
	return out
