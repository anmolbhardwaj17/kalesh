## The debug hooks traffic(cmd, opts) and gps(cmd, opts) of docs/GAME_HOOKS.md (P2-045): they drive the traffic
## stand-in (game/ai/traffic.gd) and the route line (game/ui/gps.gd) of the streamed city the way a mission would
## (start traffic, set a target); they never move the player. A child of the debug server, made on first use.
##   traffic start {count, radius, at: [x, z], mix: {car, auto, two_wheeler}, seed} | start {zone, seed} | stop | info
##           | stats {reset} | signals | life {zone} | view {reach}  (P2-161: game/debug/life_probe.gd)
##           | solid {at: [x, z], r, car, world}  (P2-292: the vehicle colliders near, and the player's contact with them;
##             car true (P2-576): the contact of the player's vehicle, driven or left standing, and where it stands;
##             P2-372 world: true adds the side contacts with walls and street props, world {contacts, depthM, what})
##           | beside {piece, at}  (P2-576: the loaded lane pieces beside a piece that traffic could move over to)
##           | why {id}  (P2-790: why agent id does or does not move over to the lane beside it now; read only)
##           | seen {reach, kinds, ring_km, parked, dressing}  (P2-432: what the camera sees, game/debug/sight_probe.gd)
##           | chain {id, depth}  (P2-1155: what a body on the space ledger ring waits on, link by link, and the rule that
##             refuses each link; game/debug/space_chain.gd; read only)
##   gps set {to: [x, y, z] or [x, z], kind: objective (default) or waypoint (P2-1068)} | clear | info | plan {from: [x, y, z], to: [x, y, z], mode, heading}
extends Node

const LifeProbe := preload("res://debug/life_probe.gd")
const SightProbe := preload("res://debug/sight_probe.gd")
const Solid := preload("res://ai/traffic_solid.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const Audit := preload("res://ai/traffic_audit.gd")
const JxOrder := preload("res://ai/traffic_jx_order.gd")
const SpaceChain := preload("res://debug/space_chain.gd")


func hook(method: String, a: Array) -> Dictionary:
	var city := get_tree().get_first_node_in_group("world_stream")
	if city == null or not city.booted:
		return {"ok": false, "error": "%s: no streamed city ready in this scene" % method}
	var cmd := str(a[0]) if a.size() > 0 else "info"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	if method == "traffic":
		match cmd:
			"start":
				return {"ok": true, "result": city.traffic.start(o)}
			"stop":
				city.traffic.stop()
				return {"ok": true, "result": city.traffic.info()}
			"info":
				return {"ok": true, "result": city.traffic.info()}
			# (P2-161) the zone traffic's numbers without the agent list, its signals, and the life metric
			"stats":
				if bool(o.get("reset", false)) and city.traffic.zone != null:
					city.traffic.zone.reset_counters()
				return {"ok": true, "result": city.traffic.info(false)}
			"signals":
				return {"ok": true, "result": city.traffic.signals.info()}
			# (P2-1135) the space ring's junction order per approach (rank, asks and grants, a minute too, waits, what
			# holds the oldest request); `of`: path id prefixes
			"junctions":
				var ls: Dictionary = city.traffic.opts.get("ls", {})
				if not ls.has("jn"):
					return {"ok": true, "result": {"on": false, "approaches": []}}
				var aps: Array = JxOrder.summary(ls.jn, o.get("of", []))
				# what holds each approach's oldest request: that body's piece, speed, wait, its own request and wait edge
				for e: Dictionary in aps:
					var by: Variant = int(e.oldestBy) if str(e.oldestBy).is_valid_int() else e.oldestBy
					var ag: Dictionary = (ls.ag as Dictionary).get(by, {})
					if not ag.is_empty():
						var rq: Dictionary = (ls.jn.reqs as Dictionary).get(by, {})
						e["byInfo"] = {"piece": ag.piece, "s": snappedf(float(ag.s), 0.1), "speed": snappedf(float(ag.speed), 0.01), "wait": snappedf(float(ag.wait), 0.1),
							"kind": ag.kind, "req": {"path": rq.get("path", ""), "why": rq.get("why", ""), "by": str(rq.get("by", ""))} if not rq.is_empty() else {},
							"held": (ls.jn.held as Dictionary).has(by), "edge": str((ls.wt as RefCounted).edges.get(by, [])), "class": str((ls.wt as RefCounted).classes.get(by, "")),
							"endheld": ag.has("endheld"), "hold": ag.has("hold_u"), "dead": ag.has("dead"), "vis": ag.get("vis"), "far": ag.get("far"),
							"lookedAt": snappedf(float(ag.get("tk", -1.0)), 0.1), "dist": snappedf(float(ag.get("dist", 0.0)), 0.1),
							"inAgents": (city.traffic.agents as Array).any(func(x: Dictionary) -> bool: return x.id == by),
							"heldPaths": str((ls.jn.held[by] as Dictionary).get("paths", [])) if (ls.jn.held as Dictionary).has(by) else "",
							"route": str((ls.space as RefCounted).bodies.get(by, {}).get("route", [])), "u": snappedf(float((ls.space as RefCounted).bodies.get(by, {}).get("u", 0.0)), 0.1),
							"front": snappedf(float((ls.space as RefCounted).bodies.get(by, {}).get("front", 0.0)), 0.1)}
						# (P2-1137) the ask time and the grant time apart (heldAt printed the ask and was read as the grant, P2-1136)
						(e["byInfo"] as Dictionary).merge(JxOrder.times(ls.jn, by))
				# (P2-1156) per signal phase of the clusters ring.json junction.phases lists: green used, grants per green, cycle
				var phs: Array = ls.jn.phases.summary() if ls.jn.phases != null else []
				return {"ok": true, "result": {"on": true, "now": ls.jn.now, "capS": ls.jn.cap_s, "approaches": aps, "phases": phs}}
			"life":
				return {"ok": true, "result": LifeProbe.parked(city, str(o.get("zone", "pd01")), str(o.get("kind", "")))}
			"view":
				return {"ok": true, "result": LifeProbe.in_view(city, float(o.get("reach", 120.0)))}
			"solid":
				return {"ok": true, "result": _solid(city, o)}
			"beside":
				# each loaded lane beside the piece, with its nearest point to `at` ([x, z]) when given
				var near_at: Variant = _vec(o.get("at"))
				var rows := []
				for id: String in Habits.siblings(str(o.get("piece", ""))):
					var q: Dictionary = city.lanes.piece(id)
					if q.is_empty() or str(q.kind) != "lane":
						continue
					var c: Dictionary = {} if near_at == null else city.lanes.closest_on(id, near_at.x, near_at.y, near_at.z)
					rows.append({"id": id, "pos": null if c.is_empty() else [c.pos.x, c.pos.y, c.pos.z]})
				return {"ok": true, "result": {"piece": str(o.get("piece", "")), "beside": rows}}
			# (P2-790) why an agent does or does not move over to the lane beside it now (traffic_audit.gd why_over)
			"why":
				return {"ok": true, "result": Audit.why_over(city.traffic, int(o.get("id", -1)))}
			# (P2-432) the parked vehicles and street props the camera sees, each by a clear ray to its own box
			"seen":
				return {"ok": true, "result": SightProbe.seen(city, o)}
			# (P2-1155) what a body on the space ledger ring waits on, link by link, and the rule refusing each
			"chain":
				var cid: Variant = o.get("id")
				if typeof(cid) == TYPE_FLOAT:
					cid = int(cid)
				return {"ok": true, "result": SpaceChain.chain(city.traffic, cid, int(o.get("depth", 8)))}
		return {"ok": false, "error": "traffic(cmd): unknown cmd %s (start, stop, info, stats, signals, life, view, solid, beside, why, seen, chain)" % cmd}
	match cmd:
		"set":
			var to: Variant = _vec(o.get("to"))
			if to == null:
				return {"ok": false, "error": "gps('set', {to}): to must be [x, z] or [x, y, z]"}
			return {"ok": true, "result": city.gps.set_target(to, str(o.get("kind", "objective")))}
		"clear":
			city.gps.clear()
			return {"ok": true, "result": city.gps.info()}
		"info":
			return {"ok": true, "result": city.gps.info()}
		"plan":
			var from: Variant = _vec(o.get("from"))
			var to2: Variant = _vec(o.get("to"))
			var mode := str(o.get("mode", "car"))
			if from == null or to2 == null or not mode in ["car", "auto", "two_wheeler", "cycle", "foot", "emergency"]:
				return {"ok": false, "error": "gps('plan', {from, to, mode}): from and to are points, mode an access mode"}
			var h := float(o.heading) if o.get("heading") is float or o.get("heading") is int else NAN
			return {"ok": true, "result": city.gps.plan(from, to2, mode, h)}
	return {"ok": false, "error": "gps(cmd): unknown cmd %s (set, clear, info, plan)" % cmd}


## The vehicle colliders (traffic_solid.gd) within `r` m (12) of `at` ([x, z]; the player when left out), and the
## player's own collision shape against them now: `contacts` (contact pairs, at most 16) and `depthM` (the deepest
## pair: how far the player's shape is inside a vehicle box; a resting contact reads about 0). `car` true (P2-576): the
## player's vehicle in place of the player (the one it drives, or the one it got out of), and `self`: where it stands.
func _solid(city: Node, o: Dictionary) -> Dictionary:
	var pl := get_tree().get_first_node_in_group("player") as Node3D
	if bool(o.get("car", false)):
		var pm := get_tree().get_first_node_in_group("player_mode")
		pl = pm.vehicle as Node3D if pm != null and is_instance_valid(pm.vehicle) else null
	var at: Vector3 = pl.global_position if pl != null else Vector3.ZERO
	var v: Variant = _vec(o.get("at"))
	if v != null:
		at = Vector3((v as Vector3).x, at.y, (v as Vector3).z)
	var space: PhysicsDirectSpaceState3D = (city as Node3D).get_world_3d().direct_space_state
	var ex: Array[RID] = []
	var cs: CollisionShape3D = null
	if pl is CollisionObject3D:
		ex.append((pl as CollisionObject3D).get_rid())
		for c: Node in pl.get_children():
			if c is CollisionShape3D and (c as CollisionShape3D).shape != null and not (c as CollisionShape3D).disabled:
				cs = c
				break
	var out := {"at": [at.x, at.y, at.z], "boxes": Solid.near(space, at, float(o.get("r", 12.0)), ex), "contacts": 0, "depthM": 0.0}
	if pl != null:
		out["self"] = [pl.global_position.x, pl.global_position.y, pl.global_position.z]
	if cs != null and (pl as CollisionObject3D).collision_layer != 0:
		var q := PhysicsShapeQueryParameters3D.new()
		q.shape = cs.shape
		q.transform = cs.global_transform
		q.collision_mask = Solid.LAYER
		q.exclude = ex
		var pts: Array[Vector3] = space.collide_shape(q, 16)
		var deep := 0.0
		for i in range(0, pts.size() - 1, 2):
			deep = maxf(deep, (pts[i] as Vector3).distance_to(pts[i + 1]))
		out.contacts = pts.size() / 2
		out.depthM = snappedf(deep, 0.001)
		# (P2-372) `world: true`: the player's shape against the world layer too (walls, street props, kerbs): the
		# contacts on its sides, not under it (a point on the other body above the box's floor by FLOOR_M), and what
		# it touched by name
		if bool(o.get("world", false)):
			out.world = _side_touch(space, cs, ex)
	return out


## Side contacts of the player's collision shape `cs` with the world layer (1): {contacts, depthM, what}.
static func _side_touch(space: PhysicsDirectSpaceState3D, cs: CollisionShape3D, ex: Array[RID]) -> Dictionary:
	const FLOOR_M := 0.08
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = cs.shape
	q.transform = cs.global_transform
	q.collision_mask = 1
	q.exclude = ex
	var pts: Array[Vector3] = space.collide_shape(q, 16)
	var half := 0.0
	if cs.shape is BoxShape3D:
		half = (cs.shape as BoxShape3D).size.y * 0.5
	var inv := cs.global_transform.affine_inverse()
	var n := 0
	var deep := 0.0
	for i in range(0, pts.size() - 1, 2):
		if (inv * pts[i + 1]).y <= -half + FLOOR_M:
			continue
		n += 1
		deep = maxf(deep, (pts[i] as Vector3).distance_to(pts[i + 1]))
	var what: Array[String] = []
	if n > 0:
		for hit: Dictionary in space.intersect_shape(q, 6):
			var c: Object = hit.get("collider")
			if c is Node:
				what.append(str((c as Node).name))
	return {"contacts": n, "depthM": snappedf(deep, 0.001), "what": what}


## [x, z] (y from the ground there is not needed: the route reads the lane height) or [x, y, z] as a Vector3; null
## when it is neither.
static func _vec(v: Variant) -> Variant:
	if not (v is Array):
		return null
	var arr: Array = v
	for e: Variant in arr:
		if not (e is float or e is int):
			return null
	if arr.size() == 2:
		return Vector3(float(arr[0]), 0.0, float(arr[1]))
	if arr.size() == 3:
		return Vector3(float(arr[0]), float(arr[1]), float(arr[2]))
	return null
