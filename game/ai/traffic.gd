## Traffic stand-in (P2-045, ARCH row `ai/`): lane followers on the lane graph of the loaded tiles, cars, autos and
## scooters, that keep to the pieces their mode may use (the access model of P2-042, lanes.gd allows): a car or an
## auto is never spawned on, and never turns into, a car-free street; a scooter may ride a two-wheeler gali. At the
## end of a piece an agent takes one of its `next` pieces its mode may use (straight ahead more often than a turn);
## with none (a dead end, a closed street ahead, a tile not loaded) it is put down again elsewhere.
## Kinematic: no physics, no signals, no lane changes. Spacing (P2-096): each agent keeps a following distance to
## any body ahead of it, of any mode and on any piece (a footprint test against every agent in the 3 x 3 grid cells
## around it, not only its own lane chain); where two paths cross the agent farther from the crossing gives way, so
## two never wait on each other; nobody is put down inside or right behind another; and `info().overlaps` counts the
## pairs whose footprints overlap (it must stay 0).
## Off until start() (the debug hook traffic(), docs/GAME_HOOKS.md): the full traffic (signals, gap acceptance, Delhi
## habits, physics near the player) is later work. Every agent's piece is checked against its mode on every tick
## (`audit`), apart from the chooser, so a scenario can prove the rule. Steps on the sim tick. World metres.
extends Node3D

const LaneRouter := preload("res://ai/lane_router.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const KitGeo := preload("res://scenes/standin/geo.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")
const Buildings := preload("res://world/systems/buildings.gd")

## Cruise speed per mode, m/s (light traffic in town).
const SPEED := {"car": 10.0, "auto": 8.0, "two_wheeler": 8.5}
## Half width of each body, metres (for keeping left in a narrow shared lane).
const HALF_W := {"car": 0.87, "auto": 0.7, "two_wheeler": 0.3}
## Half length of each stand-in body, metres (a delivered model uses its own size, meta.dims).
const HALF_L := {"car": 1.95, "auto": 1.32, "two_wheeler": 0.95}
## The bumper to bumper gap kept to a body ahead when stopped, metres, and the time gap added at speed, seconds.
const GAP_M := 1.6
const HEADWAY_S := 1.1
## Sideways clearance two bodies keep (a body this far off the path ahead is not in the way), metres.
const SIDE_M := 0.3
## Bodies are checked against the others in grid cells of this size, metres (3 x 3 cells around each).
const CELL_M := 24.0
## An agent held this long by a body that never moves (a jam of crossing paths) and far from the player is put down
## again elsewhere, seconds.
const STUCK_S := 14.0
## Lanes narrower than this are shared by both directions: an agent keeps left in them and goes at half speed.
const NARROW_M := 4.0
## No agent is put down nearer the player than this.
const CLEAR_M := 30.0

var lanes: RefCounted
var running := false
## [{id, mode, piece, s, speed, node, dist, hl, hw, wait}]
var agents: Array[Dictionary] = []
## {ticks, checks, bad, badList, entries: {mode: n}, closedToCars: {mode: n}, spawned: {mode: n}, putDown}
var audit := {}
var opts := {}
var _rng := RandomNumberGenerator.new()
var _meshes := {}
## Delivered vehicle models in use by asset id: count of agents (info().models).
var models_used := {}
var _next_id := 0


func setup(lanes_system: RefCounted) -> void:
	lanes = lanes_system


func _ready() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)


## Starts (or restarts) traffic: `count` agents (default 24) on pieces within `radius` m (default 220) of `at` ([x, z],
## the player when left out), modes drawn from `mix` ({car, auto, two_wheeler} shares), seeded by `seed`.
func start(o: Dictionary) -> Dictionary:
	stop()
	opts = {"count": int(o.get("count", 24)), "radius": float(o.get("radius", 220.0)), "seed": int(o.get("seed", 7)),
		"mix": o.get("mix", {"car": 0.4, "auto": 0.3, "two_wheeler": 0.3}),
		# P2-054 perf probe: "parked" draws every body with the parked mesh (LOD1 base), as 60 parked vehicles would
		"mesh": str(o.get("mesh", "traffic"))}
	if o.get("at") is Array and (o.at as Array).size() >= 2:
		opts["at"] = Vector3(float(o.at[0]), 0.0, float(o.at[1]))
	_rng.seed = int(opts.seed)
	audit = {"ticks": 0, "checks": 0, "bad": 0, "badList": [], "entries": {}, "closedToCars": {}, "spawned": {}, "putDown": 0}
	running = true
	for k in int(opts.count):
		var md := _pick_mode()
		var a := {"id": _next_id, "mode": md, "piece": "", "s": 0.0, "speed": 0.0, "node": null, "dist": 0.0,
			"hl": float(HALF_L[md]), "hw": float(HALF_W[md]), "wait": 0.0}
		_next_id += 1
		if _put_down(a):
			agents.append(a)
		elif is_instance_valid(a.node):
			(a.node as Node).queue_free()
	return info()


func stop() -> void:
	running = false
	for a in agents:
		if is_instance_valid(a.node):
			(a.node as Node).queue_free()
	agents.clear()
	models_used.clear()


## {on, count, agents: [{id, mode, piece, modes, pos, speed, dist}], audit, models, overlaps: [[id, id, metres]]}
func info() -> Dictionary:
	var list := []
	for a in agents:
		var p: Dictionary = lanes.piece(a.piece)
		var pos: Vector3 = (a.node as Node3D).global_position if is_instance_valid(a.node) else Vector3.ZERO
		list.append({"id": a.id, "mode": a.mode, "piece": a.piece, "modes": p.get("modes", []), "cls": p.get("cls", ""),
			"pos": [pos.x, pos.y, pos.z], "speed": a.speed, "dist": a.dist, "model": a.get("model", "")})
	return {"on": running, "count": agents.size(), "agents": list, "audit": audit, "models": models_used, "overlaps": overlaps()}


## The pairs of visible agents whose footprints overlap (boxes shrunk by 0.1 m a side), as [id, id, depth metres].
func overlaps() -> Array:
	var out := []
	var poses := _poses()
	for i in agents.size():
		var A: Dictionary = poses[i]
		if A.is_empty():
			continue
		for j in range(i + 1, agents.size()):
			var B: Dictionary = poses[j]
			if B.is_empty() or absf((B.p as Vector3).y - (A.p as Vector3).y) > 3.0:
				continue
			var depth := _box_overlap(A, B, 0.1)
			if depth > 0.0:
				out.append([agents[i].id, agents[j].id, snappedf(depth, 0.01)])
	return out


func _tick(dt: float) -> void:
	if not running or lanes == null:
		return
	audit.ticks += 1
	var focus := _focus()
	var poses := _poses()
	# the player is a body too (traffic waits behind the player's vehicle or for a person on the road); it is never
	# stepped here
	var pl := get_tree().get_first_node_in_group("player") as Node3D
	if pl != null and pl.is_inside_tree():
		var pf := -pl.global_transform.basis.z
		pf.y = 0.0
		pf = pf.normalized() if pf.length_squared() > 1e-6 else Vector3.FORWARD
		var veh := pl.has_method("foot_position")
		poses.append({"p": pl.global_position, "f": pf, "l": Vector3(pf.z, 0.0, -pf.x), "hl": 1.9 if veh else 0.35, "hw": 0.85 if veh else 0.35})
	var grid := _grid(poses)
	for i in agents.size():
		var a: Dictionary = agents[i]
		_step(a, dt, _free_ahead(i, poses, grid), focus)
		# far behind the player: put down again near it (the ring moves on)
		if is_instance_valid(a.node) and Vector2(a.node.global_position.x - focus.x, a.node.global_position.z - focus.z).length() > float(opts.radius) + 160.0:
			_put_down(a)
		if str(a.piece) == "":
			continue
		var p: Dictionary = lanes.piece(a.piece)
		audit.checks += 1
		if not LaneRouter.usable(p, a.mode):
			audit.bad += 1
			if (audit.badList as Array).size() < 10:
				audit.badList.append({"agent": a.id, "mode": a.mode, "piece": a.piece, "modes": p.get("modes", null)})


## One tick of an agent: `free` is the bumper to bumper room ahead (the footprint scan, _free_ahead); the room along
## its lane chain (around a bend the scan does not see) counts too.
func _step(a: Dictionary, dt: float, free: float, focus: Vector3) -> void:
	if str(a.piece) == "":
		a.retry = float(a.get("retry", 0.0)) - dt
		if float(a.retry) <= 0.0:
			_put_down(a)
		return
	var p: Dictionary = lanes.piece(a.piece)
	if p.is_empty():
		_put_down(a)
		return
	var want: float = SPEED[a.mode] * (0.5 if float(p.width) < NARROW_M - 0.8 else 1.0) * (0.8 if float(a.hl) > 3.0 else 1.0)
	free = minf(free, _gap_ahead(a))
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
		a.speed = move_toward(float(a.speed), want, (5.0 if want < float(a.speed) else 2.0) * dt)
	a.speed = minf(float(a.speed), cap)
	a.wait = float(a.wait) + dt if float(a.speed) < 0.05 and want < 0.05 else 0.0
	if float(a.wait) > STUCK_S and is_instance_valid(a.node):
		var np: Vector3 = (a.node as Node3D).global_position
		if Vector2(np.x - focus.x, np.z - focus.z).length() > CLEAR_M * 1.5:
			a.wait = 0.0
			_put_down(a)
			return
	a.s = float(a.s) + float(a.speed) * dt
	a.dist = float(a.dist) + float(a.speed) * dt
	while float(a.s) > float(p.length):
		var n := _choose_next(a, p)
		if n == "":
			_put_down(a)
			return
		a.s = float(a.s) - float(p.length)
		a.piece = n
		p = lanes.piece(n)
		_count_entry(a, p)
	_place(a, p)


## The bumper to bumper room to the nearest agent ahead on this piece or the pieces this one leads into (INF when none).
func _gap_ahead(a: Dictionary) -> float:
	var best := INF
	var p: Dictionary = lanes.piece(a.piece)
	var left := float(p.length) - float(a.s)
	for b in agents:
		if b.id == a.id:
			continue
		var d := INF
		if b.piece == a.piece and float(b.s) > float(a.s):
			d = float(b.s) - float(a.s)
		elif str(b.piece) in (p.next as Array):
			d = left + float(b.s)
		if d < INF:
			best = minf(best, d - float(a.hl) - float(b.hl))
	return best


## Each agent's footprint now: {p (centre), f (forward, flat, unit), l (left), hl, hw}, or {} when it is not drawn.
func _poses() -> Array:
	var out := []
	for a in agents:
		if not is_instance_valid(a.node) or not (a.node as Node3D).visible:
			out.append({})
			continue
		var xf := (a.node as Node3D).global_transform
		var f := -xf.basis.z
		f.y = 0.0
		if f.length_squared() < 1e-6:
			out.append({})
			continue
		f = f.normalized()
		out.append({"p": xf.origin, "f": f, "l": Vector3(f.z, 0.0, -f.x), "hl": float(a.hl), "hw": float(a.hw)})
	return out


func _grid(poses: Array) -> Dictionary:
	var g := {}
	for i in poses.size():
		var P: Dictionary = poses[i]
		if P.is_empty():
			continue
		var k := Vector2i(floori((P.p as Vector3).x / CELL_M), floori((P.p as Vector3).z / CELL_M))
		if g.has(k):
			(g[k] as PackedInt32Array).append(i)
		else:
			g[k] = PackedInt32Array([i])
	return g


## The bumper to bumper room ahead of agent i to any body in its way (INF when none): a body is in the way when its
## footprint reaches within SIDE_M of the agent's path. Where the paths cross (headings over about 45 degrees apart),
## the one with farther to go to the crossing gives way and stops before the other's path; the nearer one goes on.
## Bodies coming the other way pass by (keep left does the rest).
func _free_ahead(i: int, poses: Array, grid: Dictionary) -> float:
	var A: Dictionary = poses[i]
	if A.is_empty():
		return INF
	var best := INF
	var ap: Vector3 = A.p
	var af: Vector3 = A.f
	var al: Vector3 = A.l
	var ahl := float(A.hl)
	var ahw := float(A.hw)
	var k := Vector2i(floori(ap.x / CELL_M), floori(ap.z / CELL_M))
	for dx in [-1, 0, 1]:
		for dz in [-1, 0, 1]:
			var cell: Variant = grid.get(k + Vector2i(dx, dz))
			if cell == null:
				continue
			for j: int in cell:
				if j == i:
					continue
				var B: Dictionary = poses[j]
				var r: Vector3 = (B.p as Vector3) - ap
				if absf(r.y) > 3.0:
					continue
				r.y = 0.0
				var fwd := r.dot(af)
				if fwd <= 0.0 or fwd > 24.0:
					continue
				var bf: Vector3 = B.f
				var c := af.dot(bf)
				if c < -0.7:
					continue
				var ca := absf(c)
				var sa := sqrt(maxf(0.0, 1.0 - ca * ca))
				var bhl := float(B.hl)
				var bhw := float(B.hw)
				var ext_side := bhw * ca + bhl * sa
				var ext_fwd := bhl * ca + bhw * sa
				var side := r.dot(al)
				if ca < 0.7:
					# crossing paths: distances along each heading to where the centre lines meet
					var den := af.x * bf.z - af.z * bf.x
					if absf(den) < 1e-4:
						continue
					var ta := (r.x * bf.z - r.z * bf.x) / den
					var tb := (r.x * af.z - r.z * af.x) / den
					# room before A's front reaches B's path, and before B's front reaches A's path
					var ra := ta - ahl - (bhw / maxf(sa, 0.3)) - SIDE_M
					var rb := tb - bhl - (ahw / maxf(sa, 0.3)) - SIDE_M
					var in_way := absf(side) < ahw + ext_side + SIDE_M
					if in_way:
						best = minf(best, fwd - ahl - ext_fwd)
					elif ta > 0.0 and ta < 20.0 and tb > -bhl - ahw - SIDE_M and tb < 20.0:
						# both headed for the crossing: whoever is farther from it (in its own room) gives way;
						# one already over the line goes on
						var a_first := ra <= 0.0 and rb > 0.0
						var b_first := rb <= 0.0 and ra > 0.0
						if b_first or (not a_first and (rb < ra or (is_equal_approx(rb, ra) and j < i))):
							best = minf(best, ra + GAP_M)
					continue
				if absf(side) < ahw + ext_side + SIDE_M:
					best = minf(best, fwd - ahl - ext_fwd)
	return best


## Overlap depth of two footprints (separating axis test on the four box axes), each shrunk by `inset` a side; 0 when
## they do not overlap.
static func _box_overlap(A: Dictionary, B: Dictionary, inset: float) -> float:
	var d: Vector3 = (B.p as Vector3) - (A.p as Vector3)
	d.y = 0.0
	var depth := INF
	for ax: Vector3 in [A.f, A.l, B.f, B.l]:
		var ra := _half_on(A, ax) - inset
		var rb := _half_on(B, ax) - inset
		var o := ra + rb - absf(d.dot(ax))
		if o <= 0.0:
			return 0.0
		depth = minf(depth, o)
	return depth


static func _half_on(P: Dictionary, ax: Vector3) -> float:
	return float(P.hl) * absf((P.f as Vector3).dot(ax)) + float(P.hw) * absf((P.l as Vector3).dot(ax))


## One of the piece's `next` pieces the agent's mode may use, straight ahead three times as likely as a turn; "" when
## none is loaded and open to it.
func _choose_next(a: Dictionary, p: Dictionary) -> String:
	var opts_n: Array = []
	var weights: Array = []
	var e := _dir(p.pts, true)
	for n: Variant in p.next:
		var q: Dictionary = lanes.piece(str(n))
		if q.is_empty() or not LaneRouter.usable(q, a.mode) or (q.pts as PackedVector3Array).size() < 2:
			continue
		var s := _dir(q.pts, false)
		opts_n.append(str(n))
		weights.append(3.0 if e.dot(s) > 0.9 else 1.0)
	if opts_n.is_empty():
		return ""
	var total := 0.0
	for w: float in weights:
		total += w
	var r := _rng.randf() * total
	for i in opts_n.size():
		r -= float(weights[i])
		if r <= 0.0:
			return opts_n[i]
	return opts_n[opts_n.size() - 1]


## Puts an agent down on a random lane piece its mode may use, CLEAR_M to `radius` m from the focus. False when none.
func _put_down(a: Dictionary) -> bool:
	var focus := _focus()
	var cands: Array = []
	for id: String in lanes.near(focus.x, focus.z, float(opts.radius)):
		var p: Dictionary = lanes.piece(id)
		if str(p.kind) != "lane" or float(p.length) < 12.0 or not LaneRouter.usable(p, a.mode) or not (p.next as Array).size():
			continue
		var mid: Vector3 = (p.pts as PackedVector3Array)[(p.pts as PackedVector3Array).size() / 2]
		var d := Vector2(mid.x - focus.x, mid.z - focus.z).length()
		if d >= CLEAR_M and d <= float(opts.radius):
			cands.append(id)
	if cands.is_empty():
		if is_instance_valid(a.node):
			(a.node as Node3D).visible = false
		return false
	cands.sort()
	# a free spot: never inside a body or right behind one (a few tries, then the last spot drawn)
	var others := []
	for b in agents:
		if b.id != a.id and is_instance_valid(b.node) and (b.node as Node3D).visible:
			var xf := (b.node as Node3D).global_transform
			var bf := -xf.basis.z
			bf.y = 0.0
			bf = bf.normalized() if bf.length_squared() > 1e-6 else Vector3.FORWARD
			others.append({"p": xf.origin, "f": bf, "l": Vector3(bf.z, 0.0, -bf.x), "hl": float(b.hl) + GAP_M, "hw": float(b.hw) + SIDE_M})
	# a new agent gets its body first (picked for the area kit of a candidate piece), so the free spot is checked
	# with its real size (a 12 m bus, not a car)
	if not is_instance_valid(a.node):
		var first: Dictionary = lanes.piece(cands[_rng.randi_range(0, cands.size() - 1)])
		var m := MeshInstance3D.new()
		m.name = "Agent%d" % a.id
		m.mesh = _mesh_for(a, Buildings.kit_of_tile(first.get("tile")))
		m.visible = false
		add_child(m)
		a.node = m
	var pick := ""
	var p2 := {}
	var s0 := 0.0
	var found := false
	for attempt in 16:
		pick = cands[_rng.randi_range(0, cands.size() - 1)]
		p2 = lanes.piece(pick)
		s0 = _rng.randf_range(0.0, float(p2.length) * 0.6)
		var fr := _frame(p2, s0, float(a.hw))
		var dir: Vector3 = fr[1]
		dir.y = 0.0
		dir = dir.normalized() if dir.length_squared() > 1e-6 else Vector3.FORWARD
		var me := {"p": fr[0], "f": dir, "l": Vector3(dir.z, 0.0, -dir.x), "hl": float(a.hl), "hw": float(a.hw)}
		found = true
		for o: Dictionary in others:
			if absf((o.p as Vector3).y - (me.p as Vector3).y) < 3.0 and _box_overlap(me, o, 0.0) > 0.0:
				found = false
				break
		if found:
			break
		audit.spawnRetries = int(audit.get("spawnRetries", 0)) + 1
	if not found:
		# no free spot this time: hidden, and tried again a little later (_step)
		audit.spawnSkipped = int(audit.get("spawnSkipped", 0)) + 1
		a.piece = ""
		a.retry = 1.0
		if is_instance_valid(a.node):
			(a.node as Node3D).visible = false
		return false
	a.piece = pick
	a.s = s0
	a.speed = SPEED[a.mode] * 0.5
	(a.node as Node3D).visible = true
	audit.putDown += 1
	audit.spawned[a.mode] = int(audit.spawned.get(a.mode, 0)) + 1
	_count_entry(a, p2)
	_place(a, p2)
	return true


func _count_entry(a: Dictionary, p: Dictionary) -> void:
	audit.entries[a.mode] = int(audit.entries.get(a.mode, 0)) + 1
	if not ("car" in (p.get("modes", []) as Array)):
		audit.closedToCars[a.mode] = int(audit.closedToCars.get(a.mode, 0)) + 1


## Stands the body on the piece at distance s, facing along it, kept left in a narrow shared lane.
func _place(a: Dictionary, p: Dictionary) -> void:
	var fr := _frame(p, float(a.s), float(a.hw))
	var dir: Vector3 = fr[1]
	if Vector3(dir.x, 0.0, dir.z).length_squared() < 1e-6:
		return
	(a.node as Node3D).global_transform = Transform3D(Basis.looking_at(dir, Vector3.UP), fr[0])


## [position, direction] at distance s along a piece, kept left in a narrow lane (shared by both directions) by
## enough that two bodies of half width hw coming the other way pass.
func _frame(p: Dictionary, s: float, hw: float) -> Array:
	var pts: PackedVector3Array = p.pts
	var run := 0.0
	var at := pts[0]
	var dir := Vector3.FORWARD
	for i in pts.size() - 1:
		var seg := pts[i].distance_to(pts[i + 1])
		if seg < 1e-4:
			continue
		dir = (pts[i + 1] - pts[i]) / seg
		if run + seg >= s or i == pts.size() - 2:
			at = pts[i].lerp(pts[i + 1], clampf((s - run) / seg, 0.0, 1.0))
			break
		run += seg
	var w := float(p.width)
	if w > 0.0 and w < NARROW_M:
		var left := Vector3(dir.z, 0.0, -dir.x).normalized()
		# far enough for two to pass, but the body never more than 0.15 m over the lane's edge
		at += left * maxf(0.0, minf(w * 0.5 - hw * 0.6 - 0.1, w * 0.5 - hw + 0.15))
	return [at, dir]


func _focus() -> Vector3:
	if opts.has("at"):
		return opts.at
	var p := get_tree().get_first_node_in_group("player") as Node3D
	return p.global_position if p != null else Vector3.ZERO


func _pick_mode() -> String:
	var mix: Dictionary = opts.mix
	var total := 0.0
	for k: String in mix:
		total += float(mix[k])
	var r := _rng.randf() * total
	for k: String in ["car", "auto", "two_wheeler"]:
		if not mix.has(k):
			continue
		r -= float(mix[k])
		if r <= 0.0:
			return k
	return "car"


## The body of an agent: a delivered model from the vehicle set for its mode and area kit (P2-054; its own rng per
## agent, so the traffic's own draws do not change), else a stand-in per mode from the parts kit (cars in three
## paints), built once.
func _mesh_for(a: Dictionary, kit := "") -> Mesh:
	var mode: String = a.mode
	var id := int(a.id)
	var r := RandomNumberGenerator.new()
	r.seed = hash([int(opts.get("seed", 7)), id, "vehicle"])
	var pk := VehicleSet.pick("traffic", mode, kit, r)
	if not pk.is_empty():
		models_used[pk.id] = int(models_used.get(pk.id, 0)) + 1
		a.model = pk.id
		# the body's own size (meta.dims: width, height, length)
		var dims: Array = ((pk.model as Dictionary).get("meta", {}) as Dictionary).get("dims", [])
		if dims.size() >= 3:
			a.hw = float(dims[0]) * 0.5
			a.hl = float(dims[2]) * 0.5
		return VehicleSet.mesh(pk, "parked" if str(opts.get("mesh", "")) == "parked" else "traffic")
	var key := mode if mode != "car" else "car%d" % (id % 3)
	if _meshes.has(key):
		return _meshes[key]
	var sink := KitGeo.Sink.new()
	match mode:
		"auto":
			Kit.auto_rickshaw(sink, true)
		"two_wheeler":
			Kit.scooter(sink, Kit.CAR_PAINT[(id * 3) % Kit.CAR_PAINT.size()], true)
		_:
			Kit.car(sink, [Color("#eeeeec"), Color("#8a1f1f"), Color("#1f3d6b")][id % 3], "hatch", true)
	_meshes[key] = sink.to_mesh(Kit.materials())
	return _meshes[key]


static func _dir(pts: PackedVector3Array, at_end: bool) -> Vector2:
	var a := pts[maxi(0, pts.size() - 2)] if at_end else pts[0]
	var b := pts[pts.size() - 1] if at_end else pts[mini(1, pts.size() - 1)]
	return Vector2(b.x - a.x, b.z - a.z).normalized()
