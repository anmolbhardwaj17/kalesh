## The live traffic ring (P2-958, W8 of the 2026-12-03 world plan; data game/data/traffic/ring.json): lane followers
## round the player on every loaded tile, the pilot's and the frame's ("f:" pieces), outside the traffic zones (the
## golden streets pd01 and pd02 keep their own zones and signals). How many by road class: each lane piece within
## radius_m asks for its length times its class's vehicles per km, capped at max_agents; the kinds are drawn from its
## class group's mix. An agent is put down only out of the player's sight (outside the camera's view or past sight_m)
## and taken out only out of sight: past drop_m, stuck for stuck_s, or at a road's end; one that reaches a road's end
## in sight waits there until it is out of sight. No signals and no lane changes yet (W9).
## Started by the traffic node itself with the game arg --traffic-ring=on (traffic.gd _auto, once a second, when no
## zone runs) or by the hook traffic('start', {live: true}); a zone near the player (--traffic=on) takes over from it.
## Static: the traffic node holds the agents, the live state is opts.ls.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const Zone := preload("res://ai/traffic_zone.gd")
const JxPhase := preload("res://ai/traffic_jx_phase.gd")
const Buildings := preload("res://world/systems/buildings.gd")

const DATA := "res://data/traffic/ring.json"
const MOTOR := ["car", "auto", "two_wheeler"]
## Farther than this from the player an agent takes the zone's long, rare steps (traffic.gd FAR_M).
const FAR_M := 150.0
## Standing slower than this counts as standing (the junction watch), m/s.
const STAND_V := 0.3
## The bumper to bumper gap a new agent keeps to a body ahead or behind (traffic.gd GAP_M), metres.
const GAP_M := 1.6
## How many pieces ahead a turn is checked for a dead end (next_of).
const DEPTH := 4
## (P2-1013) A vehicle nobody drives this near a piece's start blocks that way on (next_of), metres.
const BLOCK_M := 20.0
## (P2-1110) The spawn through the space ledger (loaded when used: it preloads this file).
const SPAWN := "res://ai/traffic_spawn.gd"
## (P2-1111) The ring on the space ledger (loaded when used: it preloads this file).
const SPACE_RING := "res://ai/traffic_space_ring.gd"

## (P2-1015) A body this long (half length, metres: a bus) stands on its piece by its axles (chord).
const LONG_HL := 3.0
## (P2-1015) The chord a long body stands on spans this share of its length (its axles, about): on both bumpers it cut
## inside a turn into the path beside (a bus 0.19 m into a car on jf4853, 65 s held), by its middle its tail swung out.
const CHORD_K := 0.5

static var _cfg := {}


## ring.json (read once).
static func cfg() -> Dictionary:
	if _cfg.is_empty():
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
		_cfg = j if j is Dictionary else {}
	return _cfg


## What is wrong with a ring config (pure; [] when it is whole): the distances in order, every class weight a number
## 0 or more, every mix share a known kind's, every class in one group and every group with a mix.
static func problems(c: Dictionary, kinds: Dictionary) -> Array[String]:
	var out: Array[String] = []
	for key: String in ["radius_m", "drop_m", "clear_m", "sight_m", "max_agents", "stuck_s", "refresh_s", "step_s", "spawn_per_step"]:
		if not (c.get(key) is float or c.get(key) is int) or float(c.get(key)) <= 0.0:
			out.append("%s is not a number over 0" % key)
	if out.is_empty():
		if not (float(c.clear_m) < float(c.radius_m) and float(c.radius_m) < float(c.drop_m)):
			out.append("clear_m < radius_m < drop_m does not hold")
		if float(c.sight_m) > float(c.radius_m):
			out.append("sight_m is past radius_m: nothing could be put down ahead of the player")
	# (P2-1135) the junction order's wait cap, 0 or more
	var jc: Variant = c.get("junction", {})
	if not (jc is Dictionary) or not (jc.get("cap_s", 0.0) is float or jc.get("cap_s", 0.0) is int) or float(jc.get("cap_s", 0.0)) < 0.0:
		out.append("junction.cap_s is not a number 0 or more")
	# (P2-1156) the signal phases of saturated clusters (traffic_jx_phase.gd problems)
	if jc is Dictionary and jc.has("phases"):
		out.append_array(JxPhase.problems(jc.phases))
	var per: Dictionary = c.get("per_km", {})
	if not per.has("default"):
		out.append("per_km has no default")
	var groups: Dictionary = c.get("groups", {})
	var mix: Dictionary = c.get("mix", {})
	for cls: String in per:
		if not (per[cls] is float or per[cls] is int) or float(per[cls]) < 0.0:
			out.append("per_km %s is not a number 0 or more" % cls)
		var n := 0
		for g: String in groups:
			n += 1 if cls in (groups[g] as Array) else 0
		if n != 1:
			out.append("class %s is in %d groups, not 1" % [cls, n])
	for g: String in groups:
		if not mix.has(g):
			out.append("group %s has no mix" % g)
	for g: String in mix:
		var total := 0.0
		for k: String in mix[g]:
			total += float(mix[g][k])
			if not kinds.has(k):
				out.append("mix %s names kind %s, not in kinds.json" % [g, k])
		if absf(total - 1.0) > 0.02:
			out.append("mix %s adds up to %.2f, not 1" % [g, total])
	return out


## Vehicles per km a piece of road class `cls` asks for (pure).
static func per_km(c: Dictionary, cls: String) -> float:
	var per: Dictionary = c.get("per_km", {})
	return float(per.get(cls, per.get("default", 0.0)))


## The group a road class belongs to (pure): its mix is that group's.
static func group_of(c: Dictionary, cls: String) -> String:
	var groups: Dictionary = c.get("groups", {})
	for g: String in groups:
		if cls in (groups[g] as Array):
			return g
	for g: String in groups:
		if "default" in (groups[g] as Array):
			return g
	return ""


## How many agents a set of pieces asks for (pure): the sum of length x per_km, rounded, capped at max_agents.
## `pieces`: [{length, cls}].
static func target_of(c: Dictionary, pieces: Array) -> int:
	var sum := 0.0
	for p: Dictionary in pieces:
		sum += float(p.length) / 1000.0 * per_km(c, str(p.cls))
	return mini(int(round(sum)), int(c.get("max_agents", 0)))


## The kind a draw r in [0, 1) picks from a mix {kind: share} (pure; shares need not add to 1). "" for an empty mix.
static func kind_of(mix: Dictionary, r: float) -> String:
	var total := 0.0
	for k: String in mix:
		total += float(mix[k])
	if total <= 0.0:
		return ""
	var left := r * total
	var keys := mix.keys()
	keys.sort()
	for k: String in keys:
		left -= float(mix[k])
		if left < 0.0:
			return k
	return str(keys[keys.size() - 1])


## The index a draw r in [0, total) picks from cumulative weights (pure): the first whose sum passes r.
static func pick_index(cum: PackedFloat32Array, r: float) -> int:
	if cum.is_empty():
		return -1
	return mini(cum.bsearch(r, false), cum.size() - 1)


## True when a world point lies inside one of the zones' circles [[x, z, r]] (pure).
static func in_zones(x: float, z: float, zones: Array) -> bool:
	for c: Array in zones:
		if Vector2(x - float(c[0]), z - float(c[1])).length() < float(c[2]):
			return true
	return false


## The traffic node's look round, once a second (traffic.gd _auto; with --traffic=on or --traffic-ring=on): a zone
## sleeps when the player is past its sleep_m (--traffic=on only); with --traffic=on a zone starts when the player
## comes within its activate_m (taking over from the live ring); with --traffic-ring=on the live ring starts when
## nothing runs and the world round the player is in. A ring a scenario started is left alone.
static func auto_step(t: Node) -> void:
	if t.running and t.zone == null and not t.opts.has("live"):
		return
	var focus: Vector3 = t._focus()
	var off_a: Array = t.city.index.raw.get("offset", [0.0, 0.0]) if t.city != null else [0.0, 0.0]
	var off := Vector2(float(off_a[0]), float(off_a[1]))
	if t.zone != null:
		if t.auto and Vector2(focus.x - t.zone.centre.x, focus.z - t.zone.centre.z).length() > float(t.zone.d.get("sleep_m", 700.0)):
			t.stop()
		return
	Bodies.early(t)
	if t.auto:
		for id: String in Zone.zones():
			var z: Dictionary = Zone.zones()[id]
			var c := Zone.km_world(z.centre_km, off)
			if Vector2(focus.x - c.x, focus.z - c.z).length() < float(z.get("activate_m", 420.0)) and not t.lanes.near(c.x, c.z, 60.0).is_empty():
				t.start({"zone": id, "seed": 7})
				return
	# (the ring waits for the world round the player: its first bodies cost no boot frame)
	var gargs := t.get_node_or_null("/root/GameArgs")
	if t.live_on and not t.running and (gargs == null or bool(gargs.world_ready)):
		t.start({"live": true, "seed": 7})


## Starts the live ring on the traffic node (start() has reset it).
static func begin(t: Node, o: Dictionary) -> Dictionary:
	var c := cfg()
	var off: Array = t.city.index.raw.get("offset", [0.0, 0.0]) if t.city != null else [0.0, 0.0]
	var zs := []
	for id: String in Zone.zones():
		var z: Dictionary = Zone.zones()[id]
		var w := Zone.km_world(z.centre_km, Vector2(float(off[0]), float(off[1])))
		zs.append([w.x, w.z, float(z.get("radius", 400.0))])
	t.opts = {"live": true, "seed": int(o.get("seed", 7)), "mesh": str(o.get("mesh", "traffic")), "radius": float(c.radius_m),
		"ls": {"zones": zs, "cands": PackedStringArray(), "cum": PackedFloat32Array(), "total": 0.0, "target": 0, "pieces": 0,
			"refresh": -INF, "acc": 0.0, "junctionMaxS": 0.0, "junctionAt": "", "junctionWhy": {}, "held": 0, "frame": 0, "byClass": {}, "dropped": {}}}
	# (P2-1085) a ring round a fixed point (the headless soak, test_traffic_separation.gd), not the player
	if o.get("at") is Array and (o.at as Array).size() >= 2:
		t.opts["at"] = Vector3(float(o.at[0]), 0.0, float(o.at[1]))
	t.running = true
	# (P2-1111) on the space ledger with --traffic-space=on, ring.json space or {space: true}; {build: "now"} builds the
	# conflict table round the ring at once (the headless soak), else in time slices
	if bool(o.get("space", t.space_on)):
		load(SPACE_RING).begin(t, t.opts.ls, t._focus(), str(o.get("build", "")) == "now")
	step(t, float(c.step_s), t._focus())
	return t.info()


## Once a tick after the agents moved: every step_s, the far and stuck ones out of sight are taken out, the junction
## watch is kept and new agents are put down out of sight up to the target.
static func step(t: Node, dt: float, focus: Vector3) -> void:
	var c := cfg()
	var ls: Dictionary = t.opts.ls
	ls.acc = float(ls.acc) + dt
	if float(ls.acc) < float(c.step_s):
		return
	var span := float(ls.acc)
	ls.acc = 0.0
	if t.now - float(ls.refresh) >= float(c.refresh_s):
		_refresh(t, ls, c, focus)
	var gone := false
	for a: Dictionary in t.agents:
		if not bool(a.vis) or a.has("dead"):
			continue
		var d := Vector2((a.p as Vector3).x - focus.x, (a.p as Vector3).z - focus.z).length()
		var seen: bool = t._in_sight(a.p, float(c.sight_m))
		if not seen and (d > float(c.drop_m) or (t.agents.size() > int(ls.target) + 4 and d > float(c.radius_m))):
			drop(t, a, "far")
			gone = true
			continue
		# the junction watch: how long it has stood on a junction path
		var p: Dictionary = t.lanes.piece(a.piece)
		if str(p.get("kind", "")) == "path" and float(a.speed) < STAND_V:
			a["jw"] = float(a.get("jw", 0.0)) + span
			if float(a.jw) > float(ls.junctionMaxS):
				ls.junctionMaxS = snappedf(float(a.jw), 0.01)
				ls.junctionAt = str(a.piece)
				ls.junctionWhy = {"at": [snappedf((a.p as Vector3).x, 0.1), snappedf((a.p as Vector3).z, 0.1)], "playerM": snappedf(d, 0.1), "seen": seen,
					"free": snappedf(float(a.get("free", 0.0)), 0.01), "kind": a.kind}
				# (P2-1112) on the space ledger: what the wait graph names as its blocker, and its class
				if ls.get("wt") != null:
					ls.junctionWhy["edge"] = str((ls.wt as RefCounted).edges.get(a.id, []))
					ls.junctionWhy["class"] = str((ls.wt as RefCounted).classes.get(a.id, ""))
					ls.junctionWhy["speed"] = snappedf(float(a.speed), 0.01)
					ls.junctionWhy["wait"] = snappedf(float(a.wait), 0.1)
		else:
			a["jw"] = 0.0
	if gone:
		_sweep(t)
	var n := 0
	while t.agents.size() < int(ls.target) and n < int(c.spawn_per_step):
		n += 1
		put(t, ls, c, focus)


## The agent looked (traffic.gd _think): its far flag; one stuck for stuck_s out of sight is taken out. False when gone.
static func looked(t: Node, a: Dictionary, focus: Vector3) -> bool:
	a["far"] = Vector2((a.p as Vector3).x - focus.x, (a.p as Vector3).z - focus.z).length() > FAR_M
	if float(a.wait) > float(cfg().stuck_s) and not t._in_sight(a.p, float(cfg().sight_m)):
		drop(t, a, "stuck")
		return false
	return true


## An agent with no way on (traffic.gd lost): out of sight it is taken out; in sight it waits at the road's end.
static func lost(t: Node, a: Dictionary, why: String) -> void:
	var p: Dictionary = t.lanes.piece(a.piece)
	if why == "end" and not p.is_empty() and t._in_sight(a.p, float(cfg().sight_m)):
		a.s = float(p.length)
		a.speed = 0.0
		a.free = 0.0
		(t.opts.ls as Dictionary).held = int(t.opts.ls.held) + 1
		return
	drop(t, a, why)


## Takes an agent out: its body back on the shelf, counted by why (and as a pop when in sight). (P2-1110) In the ring
## on the space ledger (ls.space) every span it holds goes back at once.
static func drop(t: Node, a: Dictionary, why: String) -> void:
	if a.has("dead"):
		return
	a["dead"] = true
	var ls: Dictionary = t.opts.get("ls", {})
	if ls.has("jn"):
		load(SPACE_RING).left(ls, a.id)
	elif ls.get("space") != null:
		(ls.space as RefCounted).drop(a.id)
	t.audit.despawned[why] = int(t.audit.despawned.get(why, 0)) + 1
	if bool(a.vis) and t._in_sight(a.p, float(cfg().sight_m)):
		t.audit.popOut += 1
	a.vis = false
	t._shelve(a)


## Puts one new agent down: a piece drawn by its class's weight, a kind from its group's mix, a spot clear_m to
## radius_m from the player, out of sight, outside the zones and free of every body. False when none was found.
## (P2-1110) A ring on the space ledger (ls.space) puts through traffic_spawn.gd: the body claims its real size.
static func put(t: Node, ls: Dictionary, c: Dictionary, focus: Vector3) -> bool:
	if ls.get("space") != null:
		return load(SPAWN).put(t, ls, c, focus)
	var cands: PackedStringArray = ls.cands
	if cands.is_empty():
		return false
	var rng: RandomNumberGenerator = t.rng
	for attempt in 8:
		var p: Dictionary = t.lanes.piece(cands[pick_index(ls.cum, rng.randf() * float(ls.total))])
		if p.is_empty():
			continue
		var kind := kind_of((c.mix as Dictionary).get(group_of(c, str(p.cls)), {}), rng.randf())
		if kind == "" or not LaneRouter.usable(p, str(Bodies.kind(kind).get("mode", "car"))):
			kind = "two_wheeler"
			if not LaneRouter.usable(p, "two_wheeler"):
				continue
		if not _goes_on(t, p, str(Bodies.kind(kind).get("mode", "car")), DEPTH):
			continue
		var s0 := rng.randf_range(0.0, float(p.length) * 0.8)
		var at: Vector3 = TG.frame(p, s0, 0.9)[0]
		var d := Vector2(at.x - focus.x, at.z - focus.z).length()
		if d < float(c.clear_m) or d > float(c.radius_m) or in_zones(at.x, at.z, ls.zones) or t._in_sight(at, float(c.sight_m)):
			t.audit.spawnRetries = int(t.audit.get("spawnRetries", 0)) + 1
			continue
		# (P2-1104) the model is picked with the agent, so the spot below is judged with its real size (P2-1093: with the
		# kind's half a 12 m car_any, hw 1.47 against 0.87, was put down 0.25 m inside a car)
		var a: Dictionary = t.new_agent(kind, Buildings.kit_of_tile(p.get("tile")))
		var k: Dictionary = a.k
		var vary: Array = k.get("vary", [0.9, 1.1])
		a.v0 = rng.randf_range(float(vary[0]), float(vary[1]))
		a.piece = str(p.id)
		a.s = s0
		a.speed = float(k.get("speed", 8.0)) * float(a.v0) * 0.6
		if not _free(t, a, p):
			t.audit.spawnRetries = int(t.audit.get("spawnRetries", 0)) + 1
			continue
		t.body(a, Buildings.kit_of_tile(p.get("tile")))
		t.place(a, p)
		(a.node as Node3D).visible = true
		t.agents.append(a)
		t._dirty = true
		t.audit.putDown += 1
		t.audit.spawned[a.mode] = int(t.audit.spawned.get(a.mode, 0)) + 1
		t.audit.kinds[kind] = int(t.audit.kinds.get(kind, 0)) + 1
		ls.byClass[str(p.cls)] = int((ls.byClass as Dictionary).get(str(p.cls), 0)) + 1
		ls.frame = int(ls.frame) + (1 if str(p.id).begins_with("f:") else 0)
		t.count_entry(a, p)
		return true
	t.audit.spawnSkipped = int(t.audit.get("spawnSkipped", 0)) + 1
	return false


## {target, pieces, alive, byClass (put down), frame (put down on frame pieces), junctionMaxS, junctionAt, junctionWhy,
## held (agent ticks waiting at a road's end in sight), zones, under (the piece under the player: id and class)}
static func info(t: Node) -> Dictionary:
	var ls: Dictionary = t.opts.ls
	var f: Vector3 = t._focus()
	var hit: Dictionary = t.lanes.closest(f.x, f.y, f.z, 12.0)
	var under: Dictionary = t.lanes.piece(str(hit.get("id", "")))
	return {"target": ls.target, "pieces": ls.pieces, "alive": t.agents.size(), "byClass": ls.byClass, "frame": ls.frame, "junctionMaxS": ls.junctionMaxS,
		"junctionAt": ls.junctionAt, "junctionWhy": ls.junctionWhy, "held": ls.held, "zones": (ls.zones as Array).size(),
		"radius": float(cfg().radius_m), "sight": float(cfg().sight_m), "under": [str(under.get("id", "")), str(under.get("cls", ""))]}


## The piece an agent takes after p (traffic.gd choose_next in the live ring): one its mode may use that does not run
## into a dead end within DEPTH pieces (a piece of a tile not loaded counts as a way on), straight ahead three times as
## likely as a turn. (P2-1013) A way whose first BLOCK_M (past a junction path, on the lane it leads into) holds a
## vehicle nobody drives, the player's parked car among them, is taken only when no other is open: a junction path
## leaves no room to go round it (a two-wheeler stood 91 s on one behind the player's car in P2-958). "" when none.
## (P2-1155) On the space ledger a junction path only when the way on after it is built too (way_on_built): a path is
## never the route's last piece (its reservation needs the exit after it), so a route that took a path next_of would
## not leave ended on it, and the body stood at its line asking with no exit, naming no blocker (the frame: a body put
## down on f:s1887.4:0 took f:jf4853.13:0 at t 39.4, whose next f:s2081.4:0 runs into a dead end one piece past the
## DEPTH the lane's look reached: _goes_on looks DEPTH pieces from the piece it judges, so it judges the path's next
## DEPTH - 1 deep from the lane and DEPTH deep from the path).
static func next_of(t: Node, a: Dictionary, p: Dictionary) -> String:
	var mode := str(a.mode)
	var e := TG.dir(p.pts, true)
	var ids: Array = []
	var weights: Array = []
	var total := 0.0
	var stills := _stills(t)
	for n: Variant in p.next:
		var q: Dictionary = t.lanes.piece(str(n))
		# (P2-1111) on the space ledger only onto pieces whose conflict table is built
		if q.is_empty() or (t.sring and not q.has("cfb")) or not LaneRouter.usable(q, mode) or (q.pts as PackedVector3Array).size() < 2 or not TG.joins(p, q) or not _goes_on(t, q, mode, DEPTH):
			continue
		if t.sring and str(q.get("kind", "")) == "path" and not way_on_built(t, q, mode, DEPTH):
			continue
		var w := (3.0 if e.dot(TG.dir(q.pts, false)) > 0.9 else 1.0) * (0.001 if _blocked(t, q, stills) else 1.0)
		ids.append(str(n))
		weights.append(w)
		total += w
	if ids.is_empty():
		return ""
	var r: float = t.rng.randf() * total
	for j in ids.size():
		r -= float(weights[j])
		if r <= 0.0:
			return ids[j]
	return ids[ids.size() - 1]


## (P2-1155) True when junction path q leads on (its `next`) to a piece next_of would take after it on the space ledger:
## loaded, its conflict table built (cfb), usable by the mode, joining q and no dead end within DEPTH; a path after it
## the same way, `depth` deep at most.
static func way_on_built(t: Node, q: Dictionary, mode: String, depth: int) -> bool:
	if depth <= 0:
		return false
	for n: Variant in q.next:
		var r: Dictionary = t.lanes.piece(str(n))
		if r.is_empty() or not r.has("cfb") or not LaneRouter.usable(r, mode) or (r.pts as PackedVector3Array).size() < 2 or not TG.joins(q, r) \
				or not _goes_on(t, r, mode, DEPTH):
			continue
		if str(r.get("kind", "")) != "path" or way_on_built(t, r, mode, depth - 1):
			return true
	return false


## The vehicles nobody drives among the traffic's bodies (traffic_player.gd appends them after the agents).
static func _stills(t: Node) -> Array:
	var out := []
	for j in range((t.bodies as Array).size() - 1, -1, -1):
		var b: Dictionary = t.bodies[j]
		if b.has("k"):
			break
		if b.has("still"):
			out.append(b)
	return out


## True when a vehicle nobody drives stands across piece q within BLOCK_M of its start or, q being a junction path, on
## the first BLOCK_M of a lane it leads into.
static func _blocked(t: Node, q: Dictionary, stills: Array) -> bool:
	for b: Dictionary in stills:
		var bp: Vector3 = b.p
		for id: Variant in [q.id] + ((q.next as Array) if str(q.kind) == "path" else []):
			var c: Dictionary = t.lanes.closest_on(str(id), bp.x, bp.y, bp.z, 3.0)
			var r: Dictionary = t.lanes.piece(str(id))
			if not c.is_empty() and float(c.t) < BLOCK_M and float(c.d) < float(r.get("width", 3.0)) * 0.5 + float(b.hw):
				return true
	return false


## True when a vehicle of `mode` on piece q has a way on for `depth` more pieces (an unloaded piece counts as one).
static func _goes_on(t: Node, q: Dictionary, mode: String, depth: int) -> bool:
	if depth <= 0:
		return true
	for n: Variant in q.next:
		var r: Dictionary = t.lanes.piece(str(n))
		if r.is_empty():
			return true
		if LaneRouter.usable(r, mode) and (r.pts as PackedVector3Array).size() >= 2 and TG.joins(q, r) and _goes_on(t, r, mode, depth - 1):
			return true
	return false


## The pieces within radius_m that may get an agent, their cumulative weights and the target.
static func _refresh(t: Node, ls: Dictionary, c: Dictionary, focus: Vector3) -> void:
	ls.refresh = t.now
	var ids := PackedStringArray()
	var cum := PackedFloat32Array()
	var list := []
	var total := 0.0
	for id: String in t.lanes.near(focus.x, focus.z, float(c.radius_m)):
		var p: Dictionary = t.lanes.piece(id)
		if str(p.kind) != "lane" or float(p.length) < 12.0 or bool(p.get("private", false)) or (p.next as Array).is_empty():
			continue
		var w := float(p.length) / 1000.0 * per_km(c, str(p.cls))
		if w <= 0.0:
			continue
		var pts: PackedVector3Array = p.pts
		var mid: Vector3 = pts[pts.size() / 2]
		if in_zones(mid.x, mid.z, ls.zones):
			continue
		var open := false
		for m: String in MOTOR:
			open = open or LaneRouter.usable(p, m)
		if not open:
			continue
		ids.append(id)
		total += w
		cum.append(total)
		list.append({"length": p.length, "cls": p.cls})
	ls.cands = ids
	ls.cum = cum
	ls.total = total
	ls.pieces = ids.size()
	ls.target = target_of(c, list)


## The new agent's spot on piece p is free: no body inside its footprint lengthened by the following gap and its speed.
## The footprint is its real size (the model new_agent picked, P2-1104) where place() will draw it (t.frame_of: a long
## body on its chord). A refused spot leaves the rng and the agent's next piece as they were (the chord of a long body
## may choose its next piece, a draw), so a refusal changes no later draw; a free one keeps that choice for place().
static func _free(t: Node, a: Dictionary, p: Dictionary) -> bool:
	var rng: RandomNumberGenerator = t.rng
	var st := rng.state
	var fr: Array = t.frame_of(a, p)
	var f: Vector3 = fr[1]
	f.y = 0.0
	f = f.normalized() if f.length_squared() > 1e-6 else Vector3.FORWARD
	var at: Vector3 = (fr[0] as Vector3) + Vector3(f.z, 0.0, -f.x) * float(a.lat)
	var me := {"p": at, "f": f, "l": Vector3(f.z, 0.0, -f.x), "hl": float(a.hl) + GAP_M + float(a.speed) * 0.6, "hw": float(a.hw) + 0.15}
	# the tick's bodies (the player's among them) and the agents put down since (not in them yet)
	for b: Dictionary in (t.bodies as Array) + (t.agents as Array):
		if bool(b.get("vis", true)) and absf((b.p as Vector3).y - at.y) < 3.0 and ((b.p as Vector3) - at).length() < 40.0 and TG.box_overlap(me, b, 0.0) > 0.0:
			rng.state = st
			a.nxt = ""
			return false
	return true


## The agents taken out leave the list.
static func _sweep(t: Node) -> void:
	var keep: Array[Dictionary] = []
	for a: Dictionary in t.agents:
		if not a.has("dead"):
			keep.append(a)
	t.agents = keep
	t._dirty = true


## (P2-1015) [position, direction] of a long body (half length LONG_HL or more) on piece p: two points CHORD_K of its
## half length behind and ahead of its middle on the line it drives (its axles, about; the rear on the piece it came
## from, a.pv when that leads into p, or straight back past the start; the front straight on past the end), its middle
## half way between: on a turn it cuts a little inside as a bus's rear wheels do. Placed by its middle on the
## turn's tangent, a 12 m bus turning off the Ring Road swung its tail 2.6 m into the lane beside (traffic_ring_ito,
## a car 0.51 m inside it).
static func chord(t: Node, a: Dictionary, p: Dictionary) -> Array:
	var s := float(a.s)
	var hl := float(a.hl)
	var hw := float(a.hw)
	var rear := _along(t, a, p, s - hl * CHORD_K, hw)
	var front := _along(t, a, p, s + hl * CHORD_K, hw)
	var d := front - rear
	if Vector2(d.x, d.z).length_squared() < 1e-4:
		return TG.frame(p, s, hw, TG.keeps_left(t.lanes, p))
	return [(rear + front) * 0.5, d.normalized()]


static func _along(t: Node, a: Dictionary, p: Dictionary, s: float, hw: float) -> Vector3:
	# (P2-1016) a point past its piece's end (or before its start) walks on along the route, the chosen next piece
	# first: straight on past the end, a bus's front jumped 1.1 m sideways where its lane jogs over short pieces
	# (jf4962.0 into s1578.4 on the frame Ring Road, 23 degrees in one tick) and swept into a car beside it
	var q := p
	var ss := s
	for hop in 4:
		if ss > float(q.length):
			var nq: Dictionary = t.lanes.piece(_ahead_id(t, a, q, hop == 0 and q == p))
			if nq.is_empty():
				break
			ss -= float(q.length)
			q = nq
		elif ss < 0.0:
			var bq: Dictionary = t.lanes.piece(_behind_id(t, a, q, q == p))
			if bq.is_empty() or not (str(q.get("id", "")) in (bq.get("next", []) as Array)):
				break
			ss += float(bq.length)
			q = bq
		else:
			break
	var length := float(q.length)
	if ss < 0.0:
		var f0 := TG.frame(q, 0.0, hw, TG.keeps_left(t.lanes, q))
		return (f0[0] as Vector3) + (f0[1] as Vector3) * ss
	if ss > length:
		var f1 := TG.frame(q, length, hw, TG.keeps_left(t.lanes, q))
		return (f1[0] as Vector3) + (f1[1] as Vector3) * (ss - length)
	return TG.frame(q, ss, hw, TG.keeps_left(t.lanes, q))[0]


## The piece after q on a's route: from its own piece its chosen next (chosen now when a real agent has none yet,
## as the move would at the piece's end), else q's only next or the straightest one. "" when none.
static func _ahead_id(t: Node, a: Dictionary, q: Dictionary, own: bool) -> String:
	var nx: Array = q.get("next", [])
	if own:
		var n := str(a.get("nxt", ""))
		if n != "" and n in nx:
			return n
		if n == "" and a.has("mode") and t.has_method("choose_next"):
			a.nxt = t.choose_next(a, q)
			return str(a.nxt)
	return _straightest(t, q, nx, true)


## The piece before q on a's route: from its own piece the one it came from (a.pv), else q's only or straightest back.
static func _behind_id(t: Node, a: Dictionary, q: Dictionary, own: bool) -> String:
	if own and str(a.get("pv", "")) != "":
		return str(a.pv)
	return _straightest(t, q, q.get("back", []), false)


static func _straightest(t: Node, q: Dictionary, ids: Array, ahead: bool) -> String:
	if ids.size() == 1:
		return str(ids[0])
	var pts: PackedVector3Array = q.get("pts", PackedVector3Array())
	if ids.is_empty() or pts.size() < 2:
		return ""
	var e := TG.dir(pts, ahead)
	var best := ""
	var bd := -2.0
	for id: Variant in ids:
		var r: Dictionary = t.lanes.piece(str(id))
		if r.is_empty() or (r.pts as PackedVector3Array).size() < 2:
			continue
		var d := e.dot(TG.dir(r.pts, not ahead))
		if d > bd:
			bd = d
			best = str(id)
	return best
