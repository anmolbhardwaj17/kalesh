## Traffic on the lane model (P2-045 stand-in, P2-096 spacing, P2-161 kinds, zones and signals; ARCH row `ai/`; the
## seed of the P3 traffic system). Lane followers on the lane graph of the loaded tiles. An agent is one vehicle of a
## kind (kinds.json, traffic_bodies.gd) on the pieces its access mode may use (P2-042), at its kind's speed, keeping a
## following distance to any body ahead on any piece (a footprint scan, traffic_geo.gd); it gives way where paths cross,
## stops at a red signal (traffic_signals.gd), horns, and moves over past a body that stands. Kinematic: the player and
## a vehicle nobody drives (traffic_player.gd) are bodies it waits for and passes, never pushes; each body carries a
## box the player hits (traffic_solid.gd, P2-292). In the live ring a step never ends inside another body (P2-1085,
## traffic_guard.gd).
## Three ways to run it: the live ring (P2-958, traffic_live.gd, round the player outside the zones, --traffic-ring=on);
## a zone (traffic_zone.gd, zones.json) with signals, by start({zone}) or by itself near the player (--traffic=on);
## the old ring stand-in (start({count, radius, ...})): agents on random pieces round the player, put down again.
## Pieces are checked against the mode every tick (`audit`); overlaps and bodies off their lane are counted. Sim tick.
extends Node3D

## An agent sounded its horn (`why`: green, the signal changed and the queue stands; blocked, a body stands in its way).
signal horn(agent: int, kind: String, pos: Vector3, why: String)

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const Zone := preload("res://ai/traffic_zone.gd")
const Signals := preload("res://ai/traffic_signals.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const Ring := preload("res://ai/traffic_ring.gd")
const Live := preload("res://ai/traffic_live.gd")
const Audit := preload("res://ai/traffic_audit.gd")
const Solid := preload("res://ai/traffic_solid.gd")
const PlayerBodies := preload("res://ai/traffic_player.gd")
const Indicators := preload("res://ai/traffic_indicators.gd")
const Riders := preload("res://ai/traffic_riders.gd")
const Turns := preload("res://ai/traffic_turns.gd")
const Sweep := preload("res://ai/traffic_sweep.gd")
const Guard := preload("res://ai/traffic_guard.gd")
const Buildings := preload("res://world/systems/buildings.gd")

## The bumper to bumper gap kept to a body ahead when stopped, metres, and the time gap added at speed, seconds.
const GAP_M := 1.6
const HEADWAY_S := 1.1
## Bodies are checked against the others in grid cells of this size, metres (3 x 3 cells around each).
const CELL_M := 24.0
## A zone agent held this long by a body that never moves, far from the player, is taken out (counted: `stuck`).
const ZONE_STUCK_S := 45.0
## Overlaps are looked for every this many ticks (traffic_audit.gd).
const OVERLAP_EVERY := 4
## Zone agents look every THINK ticks; one farther than FAR_M from the player takes one long step every FAR_EVERY
## ticks and looks at every second of those. The grid of bodies is made again every GRID_EVERY ticks.
const THINK := 6
const FAR_M := 150.0
const FAR_EVERY := 8
const GRID_EVERY := 4
## Bodies of agents a zone took out wait here for the next agent of their kind (at most this many a kind).
const POOL := 24
## The tick's cost is measured after the first seconds of a run (the fill builds bodies).
const WARM_S := 2.0

var lanes: RefCounted
var city: Node = null
var running := false
## [{id, kind, k (the kind's data), mode, piece, nxt, s, speed, node, dist, hl, hw, wait, v0, lat, bias, from, p, f, l, vis, held, ...}]
var agents: Array[Dictionary] = []
## {ticks, checks, bad, badList, entries: {mode: n}, closedToCars: {mode: n}, spawned: {mode: n}, putDown, ...}
var audit := {}
var opts := {}
## The live zone (traffic_zone.gd), null in ring mode.
var zone: RefCounted = null
var signals: Node3D = null
## (P2-308) The crowd riders on the seats near the camera (traffic_riders.gd), when the street has people.
var riders: Node3D = null
## Zones start by themselves near the player (--traffic=on; the default outside --verify).
var auto := false
## (P2-958) The live ring round the player on every tile outside the zones (traffic_live.gd): --traffic-ring=on.
var live_on := false
## Delivered vehicle models in use by asset id: count of agents (info().models).
var models_used := {}
var rng := RandomNumberGenerator.new()
var by_piece := {}
var bodies: Array = []
var grid := {}
## (P2-786) How many bodies the grid was made from: when the player's bodies change in number between two grids (a
## vehicle nobody drives freed or hidden: bench('worst') takes its cars out), the grid is made again at once, or its
## indices would run past the bodies (free_ahead out of bounds, about 50 SCRIPT ERRORs an aa_cost_people run).
var _grid_n := -1
var now := 0.0
var _next_id := 0
var _acc := 0.0
var _cost := {"us": 0.0, "max": 0.0, "n": 0}
## shelf key (Bodies.shelf_of: the model id, a stand-in's kind) -> [{node, hl, hw, model}]: bodies ready to use again
## (a zone's agents come and go all the time). Keyed by model (P2-1104), so a body off the shelf is its agent's size.
var _pool := {}
var _dirty := true


func setup(lanes_system: RefCounted, world: Node = null) -> void:
	lanes = lanes_system
	city = world
	signals = Signals.new()
	signals.name = "Signals"
	signals.setup(lanes, world)
	add_child(signals)
	signals.aspect_changed.connect(func(id: String, group: String, aspect: int) -> void: Habits.on_aspect(self, id, group, aspect))
	var args := OS.get_cmdline_user_args()
	if world != null and Riders.wanted(args):
		riders = Riders.new()
		riders.city = world
		add_child(riders)
	live_on = world != null and "--traffic-ring=on" in args
	auto = world != null and ("--traffic=on" in args or (not "--traffic=off" in args and not "--verify" in args and not "--grey" in args))


func _ready() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)


## Starts (or restarts) traffic. {zone: id, seed}: that zone's flows and signals. Else the ring: `count` agents
## (default 24) on pieces within `radius` m (default 220) of `at` ([x, z], the player when left out), modes drawn from
## `mix` ({car, auto, two_wheeler} shares), seeded by `seed`; mesh `parked` draws every body with its parked mesh.
func start(o: Dictionary) -> Dictionary:
	stop()
	audit = Audit.fresh()
	_cost = {"us": 0.0, "max": 0.0, "n": 0}
	rng.seed = int(o.get("seed", 7))
	signals.reset(int(o.get("seed", 7)))
	now = _now()
	audit["t0"] = now
	if o.has("zone"):
		var z := Zone.new()
		var off: Array = city.index.raw.get("offset", [0.0, 0.0]) if city != null else [0.0, 0.0]
		if not z.setup(str(o.zone), self, lanes, Vector2(float(off[0]), float(off[1])), int(o.get("seed", 7)), now):
			return info()
		opts = {"zone": str(o.zone), "seed": int(o.get("seed", 7)), "mesh": str(o.get("mesh", "traffic")), "radius": z.radius}
		zone = z
		running = true
		audit["filled"] = z.fill(_focus())
		return info()
	if bool(o.get("live", false)):
		return Live.begin(self, o)
	opts = {"count": int(o.get("count", 24)), "radius": float(o.get("radius", 220.0)), "seed": int(o.get("seed", 7)),
		"mix": o.get("mix", {"car": 0.4, "auto": 0.3, "two_wheeler": 0.3}),
		# P2-054 perf probe: "parked" draws every body with the parked mesh (LOD1 base), as 60 parked vehicles would
		"mesh": str(o.get("mesh", "traffic"))}
	if o.get("at") is Array and (o.at as Array).size() >= 2:
		opts["at"] = Vector3(float(o.at[0]), 0.0, float(o.at[1]))
	running = true
	for k in int(opts.count):
		var a := new_agent(str(Bodies.RING_KIND[Ring.pick_mode(self)]))
		if Ring.put_down(self, a):
			agents.append(a)
		elif is_instance_valid(a.node):
			(a.node as Node).queue_free()
	return info()


func stop() -> void:
	running = false
	if riders != null:
		riders.clear()
	zone = null
	for a in agents:
		if is_instance_valid(a.node):
			(a.node as Node).queue_free()
	agents.clear()
	for kind: String in _pool:
		for b: Dictionary in _pool[kind]:
			if is_instance_valid(b.node):
				(b.node as Node).queue_free()
	_pool.clear()
	models_used.clear()
	by_piece.clear()
	bodies.resize(0)
	grid.clear()
	_grid_n = -1
	_dirty = true


## A new agent of a kind, not yet on a piece and with no body. Its model is picked now (P2-1104, Bodies.pick: its own
## seeded draw, for the area kit `kit` of the tile it starts on), so a.hl, a.hw and a.hh are its drawn size from here
## on: the spawn check, the scans, the solid box and the audit all read that one size. (P2-1110) `draw`: Bodies.pick.
func new_agent(kind_id: String, kit := "", draw := -1) -> Dictionary:
	var k := Bodies.kind(kind_id)
	var half: Array = k.get("half", [1.95, 0.87])
	var a := {"id": _next_id, "kind": kind_id, "k": k, "mode": str(k.get("mode", "car")), "piece": "", "nxt": "", "s": 0.0, "speed": 0.0,
		"node": null, "dist": 0.0, "hl": float(half[0]), "hw": float(half[1]), "wait": 0.0, "v0": 1.0, "lat": 0.0, "bias": 0.0, "from": "",
		"lc": 0.0, "model": "", "far": false, "free": INF, "cruise": float(k.get("speed", 8.0)), "p": Vector3.ZERO, "f": Vector3.FORWARD, "l": Vector3.LEFT, "vis": false, "held": false, "horn_at": 0.0, "horn_t": -99.0}
	_next_id += 1
	Bodies.pick(a, int(opts.get("seed", 7)), kit, draw)
	return a


## The agent's body: the mesh of the model new_agent picked (`kit` only for an agent that has no pick yet), made once
## or taken off the shelf of that model, hidden until the agent stands on a piece. Its size stays the pick's.
func body(a: Dictionary, kit: String) -> void:
	if is_instance_valid(a.node):
		return
	if not a.has("pk"):
		Bodies.pick(a, int(opts.get("seed", 7)), kit)
	var waiting: Array = _pool.get(Bodies.shelf_of(a), [])
	if not waiting.is_empty():
		var b: Dictionary = waiting.pop_back()
		a.node = b.node
		a.erase("pk")
		return
	audit["bodies"] = int(audit.get("bodies", 0)) + 1
	var m := MeshInstance3D.new()
	m.name = "Agent%d" % a.id
	m.mesh = Bodies.mesh_for(a, int(opts.get("seed", 7)), kit, str(opts.get("mesh", "")) == "parked", models_used)
	Bodies.dress(m, a)
	add_child(m)
	Solid.attach(m, float(a.hl), float(a.hw), Solid.height_of(a))
	a.node = m


## Puts a new agent of `kind_id` on a piece at distance s0 (under 0: at its start) when the spot is free: no body
## inside it or right ahead. `speed_k` is its first speed as a share of its cruise. Zone agents only.
func spawn(kind_id: String, piece_id: String, s0: float, speed_k: float, why: String) -> bool:
	var p: Dictionary = lanes.piece(piece_id)
	if p.is_empty() or (p.pts as PackedVector3Array).size() < 2:
		return false
	var a := new_agent(kind_id, Buildings.kit_of_tile(p.get("tile")))
	var k: Dictionary = a.k
	if not LaneRouter.usable(p, str(a.mode)):
		_next_id -= 1
		return false
	body(a, Buildings.kit_of_tile(p.get("tile")))
	var vary: Array = k.get("vary", [1.0, 1.0])
	a.v0 = rng.randf_range(float(vary[0]), float(vary[1])) * zone.speed_of(kind_id, k) / maxf(0.1, float(k.get("speed", 8.0)))
	var room := maxf(0.0, float(p.width) * 0.5 - float(a.hw) - 0.12)
	a.bias = rng.randf_range(-1.0, 1.0) * minf(float(k.get("lat", 0.0)), room)
	a.lat = a.bias
	a.piece = piece_id
	a.s = clampf(s0 if s0 >= 0.0 else float(a.hl) + 0.5, 0.0, float(p.length))
	a.speed = float(k.get("speed", 8.0)) * float(a.v0) * speed_k
	place(a, p)
	# the spot must be free: its footprint lengthened by the following gap ahead and behind
	var me := {"p": (a.p as Vector3) , "f": a.f, "l": a.l, "hl": float(a.hl) + GAP_M + float(a.speed) * 0.6, "hw": float(a.hw) + 0.15}
	for b: Dictionary in (bodies if not bodies.is_empty() else agents):
		if bool(b.vis) and absf((b.p as Vector3).y - (a.p as Vector3).y) < 3.0 and ((b.p as Vector3) - (a.p as Vector3)).length() < 40.0 and TG.box_overlap(me, b, 0.0) > 0.0:
			_shelve(a)
			return false
	(a.node as Node3D).visible = true
	agents.append(a)
	bodies.append(a)
	_dirty = true
	audit.putDown += 1
	audit.spawned[a.mode] = int(audit.spawned.get(a.mode, 0)) + 1
	audit.kinds[kind_id] = int(audit.kinds.get(kind_id, 0)) + 1
	if why == "source" and _in_sight(a.p, 150.0):
		audit.popIn += 1
	count_entry(a, p)
	return true


## Makes a body of a kind ready on the shelf (a zone's spares: its sources' first vehicles then cost no frame).
func spare(kind_id: String) -> void:
	var a := new_agent(kind_id)
	body(a, "")
	_shelve(a)


## {on, count, agents: [...], audit, models, overlaps: [[id, id, metres]], zone, signals, cost}
func info(with_agents := true) -> Dictionary:
	var list := []
	if with_agents:
		for a in agents:
			var p: Dictionary = lanes.piece(a.piece)
			var pos: Vector3 = a.p if bool(a.vis) else Vector3.ZERO
			list.append({"id": a.id, "mode": a.mode, "kind": a.kind, "piece": a.piece, "modes": p.get("modes", []), "cls": p.get("cls", ""),
				"pos": [pos.x, pos.y, pos.z], "speed": a.speed, "dist": a.dist, "model": a.get("model", ""), "held": a.held, "lat": a.lat, "yaw": a.get("yaw", 0.0), "steer": a.get("steer", 0.0), "ind": a.get("ind", 0), "hz": a.get("hz", false), "indLit": Indicators.lit(a, now), "head": [(a.get("hd", a.f) as Vector3).x, (a.get("hd", a.f) as Vector3).z],
				"s": a.get("s", 0.0), "len": p.get("length", 0.0), "wait": a.get("wait", 0.0), "from": a.get("from", ""),
				"rider": is_instance_valid(a.node) and bool((a.node as Node).get_meta("rider", false))})
	return {"on": running, "auto": auto, "count": agents.size(), "agents": list, "audit": audit, "models": models_used, "overlaps": overlaps(),
		"zone": zone.info(now) if zone != null else null, "live": Live.info(self) if opts.has("live") else null, "signals": signals.info(), "indicators": Indicators.info(self), "riders": riders.info() if riders != null else {},
		"cost": {"tickMs": snappedf(float(_cost.us) / maxf(1.0, float(_cost.n)) / 1000.0, 0.001), "tickMsMax": snappedf(float(_cost.max) / 1000.0, 0.001), "ticks": _cost.n}}


## The pairs of visible agents whose footprints overlap (boxes shrunk by 0.1 m a side), as [id, id, depth metres].
func overlaps() -> Array:
	var out := []
	var all: Array = agents
	for hit: Array in TG.overlaps(all, all.size(), TG.grid(all, CELL_M), CELL_M, 0.1):
		out.append([agents[int(hit[0])].id, agents[int(hit[1])].id, hit[2]])
	return out


## The footprint overlap test (traffic_geo.gd), under the name the parked placement and the tests call.
static func _box_overlap(A: Dictionary, B: Dictionary, inset: float) -> float:
	return TG.box_overlap(A, B, inset)


func _tick(dt: float) -> void:
	if lanes == null:
		return
	now = _now()
	signals.step(dt, now)
	if auto or live_on:
		_auto(dt)
	if not running:
		if riders != null:
			riders.sync([], dt, get_viewport().get_camera_3d())
		return
	var t0 := Time.get_ticks_usec()
	audit.ticks += 1
	var focus := _focus()
	var n := agents.size()
	# the grid and the agents by piece are made again every few ticks, and at once when an agent came or went
	bodies.resize(0)
	bodies.append_array(agents)
	# the player is a body too (traffic waits behind the player's vehicle or for a person on the road), and so is a
	# vehicle nobody drives (P2-576: the car the player left in a lane); they are never stepped here
	PlayerBodies.append(bodies, get_tree(), opts.has("live"))
	var fresh := _dirty or int(audit.ticks) % GRID_EVERY == 0 or bodies.size() != _grid_n
	_dirty = false
	if fresh:
		grid = TG.grid(bodies, CELL_M)
		_grid_n = bodies.size()
		by_piece.clear()
		for i in n:
			var pid := str(agents[i].piece)
			if pid != "":
				if by_piece.has(pid):
					(by_piece[pid] as Array).append(i)
				else:
					by_piece[pid] = [i]
		if zone != null:
			signals.note(by_piece, agents)
	var dead := false
	var tick := int(audit.ticks)
	for i in n:
		var a: Dictionary = agents[i]
		if zone == null and not opts.has("live"):
			# the ring: every agent looks and moves every tick
			if _think(a, i, dt, focus):
				_move(a, i, dt)
			Ring.after_step(self, a, focus)
		else:
			# a zone or the live ring: an agent far from the player takes one long step every FAR_EVERY ticks and looks
			# at every second one; a near one moves every tick and looks every THINK ticks (the room an agent saw shrinks by what it
			# drives in between, so it never runs into what it saw)
			var turn := tick + int(a.id)
			if bool(a.far):
				if turn % FAR_EVERY != 0:
					continue
				if (turn / FAR_EVERY) % 2 != 0 or _think(a, i, dt * FAR_EVERY * 2.0, focus):
					_go(a, i, dt * FAR_EVERY)
			elif turn % THINK != 0 or _think(a, i, dt * THINK, focus):
				_go(a, i, dt)
		if a.has("dead"):
			dead = true
			continue
		if zone == null and str(a.piece) != "":
			Audit.agent(self, a, lanes.piece(a.piece))
	if dead:
		var keep: Array[Dictionary] = []
		for a in agents:
			if not a.has("dead"):
				keep.append(a)
		agents = keep
		_dirty = true
	if opts.has("live"):
		Live.step(self, dt, focus)
	if tick % OVERLAP_EVERY == 0:
		Audit.overlaps(self, n)
		Audit.slides(self, n)
	if zone != null:
		# after the agents: a source's new vehicle sees where every body stands now
		zone.step(dt, now)
	if riders != null:
		riders.sync(agents, dt, get_viewport().get_camera_3d())
	var us := float(Time.get_ticks_usec() - t0)
	if now - float(audit.get("t0", now)) > WARM_S:
		_cost.us = float(_cost.us) + us
		_cost.n = int(_cost.n) + 1
		_cost.max = maxf(float(_cost.max), us)


## An agent looks: the bumper to bumper room ahead of it (the footprint scan, the agents ahead on its lane chain
## around a bend the scan does not see, and a red signal's stop line), kept in a.free with the speed it would like
## (a.cruise); then its habits (horns, moving over). `dt` is the time since it last looked. False when the agent has
## no piece to move on (waiting for a free spot, taken out).
func _think(a: Dictionary, i: int, dt: float, focus: Vector3) -> bool:
	if str(a.piece) == "":
		a.retry = float(a.get("retry", 0.0)) - dt
		if float(a.retry) <= 0.0:
			Ring.put_down(self, a)
		return false
	var p: Dictionary = lanes.piece(a.piece)
	if p.is_empty():
		lost(a, "unloaded")
		return false
	var k: Dictionary = a.k
	var cruise: float = float(k.speed) * float(a.v0) * (0.5 if float(p.width) < TG.NARROW_M - 0.8 else 1.0) * (0.8 if float(a.hl) > 3.0 else 1.0)
	var fr := Habits.room_ahead(self, a, i)
	# the live ring: also the joins, a bus's band and a mutual stand (traffic_guard.gd room, P2-1016, P2-1085)
	var free := Guard.room(self, a, i, p, fr, minf(fr.x, _gap_ahead(a, i, p)), dt) if opts.has("live") else minf(fr.x, _gap_ahead(a, i, p))
	# a red signal ahead: how far the front may still go
	var hold := INF
	if zone != null and signals.approaches.has(a.piece):
		if str(a.nxt) == "":
			a.nxt = choose_next(a, p)
		hold = signals.room(a, p, str(a.nxt), signals.box_busy(str(a.piece)), dt)
	a.held = hold < INF
	# until its next look the agent takes the body ahead to keep its speed (a stop line stands still)
	var lead_v := 0.0
	if int(fr.y) >= 0 and fr.x <= free and free <= hold + GAP_M:
		var ahead: Dictionary = bodies[int(fr.y)]
		lead_v = maxf(0.0, float(ahead.get("speed", 0.0)) * (a.f as Vector3).dot(ahead.f))
	a["lead_v"] = lead_v
	a["free"] = minf(free, hold + GAP_M)
	a["cruise"] = cruise
	if zone == null and not opts.has("live"):
		return not Ring.stuck(self, a, focus)
	# (P2-1013) the live ring: its own far flag and stuck watch, then the zone's habits (moving over past a body that stands)
	if zone == null and not Live.looked(self, a, focus):
		return false
	if zone != null:
		a["far"] = Vector2((a.p as Vector3).x - focus.x, (a.p as Vector3).z - focus.z).length() > FAR_M
		Audit.agent(self, a, p)
	Habits.step(self, a, i, p, dt, int(fr.y), cruise, float(a.free) - GAP_M < maxf(2.0, cruise * HEADWAY_S + 2.0))
	Indicators.think(self, a, p)
	return not a.has("dead")


## An agent moves `dt` on: toward the speed the room it saw allows, never further than that room, along its piece
## and on to the next, sideways toward its place in the lane.
func _move(a: Dictionary, i: int, dt: float) -> void:
	var p: Dictionary = lanes.piece(a.piece)
	if p.is_empty():
		lost(a, "unloaded")
		return
	var k: Dictionary = a.k
	var want := float(a.cruise)
	var free := float(a.free)
	# stop GAP_M short; ease off over the time gap at cruise speed
	var room := free - GAP_M
	var ease := maxf(2.0, want * HEADWAY_S + 2.0)
	if room <= 0.0:
		want = 0.0
	elif room < ease:
		want *= room / ease
	# never move more this tick than the room ahead (a hard limit: no catching up into a body)
	var cap := maxf(0.0, free - 0.4) / maxf(dt, 1e-3)
	if room <= 0.0:
		a.speed = 0.0 if free < GAP_M * 0.5 else move_toward(float(a.speed), 0.0, 8.0 * dt)
	else:
		a.speed = move_toward(float(a.speed), want, (float(k.get("brake", 5.0)) if want < float(a.speed) else float(k.get("accel", 2.0))) * dt)
	a.speed = minf(float(a.speed), cap)
	a.wait = float(a.wait) + dt if float(a.speed) < 0.05 and want < 0.05 else 0.0
	var step := float(a.speed) * dt
	var s0 := float(a.s)
	a.s = s0 + step
	a.dist = float(a.dist) + step
	a.free = free - step + float(a.get("lead_v", 0.0)) * dt
	if zone != null:
		zone.count(a, s0)
	if zone != null or opts.has("live"):
		Habits.slide(self, a, i, dt)
	while float(a.s) > float(p.length):
		var nx := str(a.nxt) if str(a.nxt) != "" and not lanes.piece(str(a.nxt)).is_empty() else choose_next(a, p)
		if nx == "":
			lost(a, "end")
			return
		a.s = float(a.s) - float(p.length)
		a.pv = a.piece
		a.piece = nx
		a.nxt = ""
		a.erase("red")
		a.erase("go")
		p = lanes.piece(nx)
		count_entry(a, p)
	place(a, p)
	if zone != null and zone.outside(a.p):
		lost(a, "exit")


## (P2-1085) A step of the live ring under the separation guard (traffic_guard.gd): never into another body's box.
func _go(a: Dictionary, i: int, dt: float) -> void:
	var g: Variant = Guard.before(self, a, i, dt) if opts.has("live") else null
	_move(a, i, dt)
	Guard.after(self, a, g, dt)


## The bumper to bumper room to the nearest agent ahead on this piece (in its way: not one riding beside it) or, near
## the piece's end, on the piece it leads into (INF when none).
func _gap_ahead(a: Dictionary, i: int, p: Dictionary) -> float:
	var best := INF
	var left := float(p.length) - float(a.s)
	for j: int in by_piece.get(a.piece, []):
		if j == i:
			continue
		var b: Dictionary = agents[j]
		if float(b.s) > float(a.s) and absf(float(b.lat) - float(a.lat)) < float(a.hw) + float(b.hw) + TG.SIDE_M:
			best = minf(best, float(b.s) - float(a.s) - float(a.hl) - float(b.hl))
	if left < 40.0:
		for nid: Variant in ([a.nxt] if str(a.nxt) != "" else p.next):
			for j: int in by_piece.get(str(nid), []):
				var b: Dictionary = agents[j]
				best = minf(best, left + float(b.s) - float(a.hl) - float(b.hl))
	return best


## The piece an agent takes after `p`: one its mode may use. In a zone the zone's turn weights (through, unless its
## data says more); in the ring straight ahead three times as likely as a turn. "" when none is loaded and open to it.
func choose_next(a: Dictionary, p: Dictionary) -> String:
	return Live.next_of(self, a, p) if opts.has("live") else Turns.next_for(self, a.k, p, str(a.mode))


## An agent with no way on (its tile gone, a dead end, the zone's edge): the ring puts it down elsewhere, a zone takes
## it out.
func lost(a: Dictionary, why: String) -> void:
	if zone == null:
		if opts.has("live"):
			Live.lost(self, a, why)
		else:
			Ring.put_down(self, a)
		return
	a["dead"] = true
	a.vis = false
	audit.despawned[why] = int(audit.despawned.get(why, 0)) + 1
	if why != "exit" and _in_sight(a.p, 150.0):
		audit.popOut += 1
	_shelve(a)


## Puts an agent's body away for the next agent of its kind (or frees it when the kind's shelf is full).
func _shelve(a: Dictionary) -> void:
	if not is_instance_valid(a.node):
		return
	var key := Bodies.shelf_of(a)
	var waiting: Array = _pool.get(key, [])
	Solid.off(a.node)
	if waiting.size() >= POOL:
		(a.node as Node).queue_free()
	else:
		(a.node as Node3D).visible = false
		waiting.append({"node": a.node, "hl": a.hl, "hw": a.hw, "model": a.model})
		_pool[key] = waiting
	a.node = null


func count_entry(a: Dictionary, p: Dictionary) -> void:
	audit.entries[a.mode] = int(audit.entries.get(a.mode, 0)) + 1
	if not ("car" in (p.get("modes", []) as Array)):
		audit.closedToCars[a.kind] = int(audit.closedToCars.get(a.kind, 0)) + 1
		if a.kind != a.mode:
			audit.closedToCars[a.mode] = int(audit.closedToCars.get(a.mode, 0)) + 1
	# a junction path that turns (not the straightest way on) by kind: "no car turns at the crossing" reads this
	if str(p.kind) == "path" and zone != null and (zone.d.get("turns", {}) as Dictionary).has(str(p.id)):
		var key := "%s %s" % [str(p.id), a.kind]
		audit.turns[key] = int(audit.turns.get(key, 0)) + 1


## [point, direction] of agent a's line on piece p at a.s, as place() stands it (a live ring long body on its chord,
## which may choose its next piece: a draw of the rng).
func frame_of(a: Dictionary, p: Dictionary) -> Array:
	return Live.chord(self, a, p) if opts.has("live") and float(a.hl) >= Live.LONG_HL else TG.frame(p, float(a.s), float(a.hw), zone == null and TG.keeps_left(lanes, p))


## Stands the body on the piece at distance s, facing along it turned by its curve across the lane (P2-546), `lat`
## metres left of the lane's middle (kept left in a narrow shared lane), and keeps its footprint (p, f, l) for the scan.
func place(a: Dictionary, p: Dictionary) -> void:
	var fr := frame_of(a, p)
	var dir: Vector3 = fr[1]
	var flat := Vector3(dir.x, 0.0, dir.z)
	if flat.length_squared() < 1e-6:
		return
	flat = flat.normalized()
	var left := Vector3(flat.z, 0.0, -flat.x)
	var pos: Vector3 = (fr[0] as Vector3) + left * float(a.lat)
	a.p = pos
	a.f = flat
	a.l = left
	a.vis = true
	a["jx"] = str(p.kind) == "path"
	(a.node as Node3D).global_transform = Habits.pose(a, dir, pos)
	Solid.put(a.node, bool(a.far))


func _auto(dt: float) -> void:
	_acc += dt
	if _acc >= 1.0:
		_acc = 0.0
		Live.auto_step(self)


## True when a point is within `reach` metres of the camera and inside what it sees.
func _in_sight(at: Vector3, reach: float) -> bool:
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	return cam != null and cam.global_position.distance_to(at) < reach and cam.is_position_in_frustum(at + Vector3.UP)


func sound_horn(a: Dictionary, why: String) -> void:
	a.horn_t = now
	audit.horns[why] = int(audit.horns.get(why, 0)) + 1
	horn.emit(int(a.id), str(a.kind), a.p, why)
	var sfx := str((a.k as Dictionary).get("horn_sfx", ""))
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event("traffic:horn", {"agent": a.id, "kind": a.kind, "pos": [(a.p as Vector3).x, (a.p as Vector3).y, (a.p as Vector3).z], "why": why, "sfx": sfx})


func _now() -> float:
	var clock := get_node_or_null("/root/SimClock")
	return float(clock.t) if clock != null else 0.0


func _focus() -> Vector3:
	if opts.has("at"):
		return opts.at
	var p := get_tree().get_first_node_in_group("player") as Node3D
	return p.global_position if p != null else Vector3.ZERO
