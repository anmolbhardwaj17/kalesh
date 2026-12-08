## How a people zone wakes in frame slices (P2-517; split from game/ai/people.gd, which it works on: `pp`). The start
## one part a tick (prep), the walk grids by the clock, then the end in slices of FINISH_US: links, the stands laid out
## (people_layout.gd stands_begin, stands_step), the people put down stand by stand and path by path in the same draws
## as at once, then the animals. All at once it took about 40 ms (start) and 50 to 58 ms (end) in one tick as a car came
## into PD-01 at speed.
extends RefCounted

const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")
const Spots := preload("res://ai/people_spots.gd")
const Animals := preload("res://ai/street_animals.gd")
const Layout := preload("res://ai/people_layout.gd")


## The start of a wake, one part a tick: the zone's things, its lanes, the crowd's bodies and the animals (once), then
## its paths. True when done.
static func prep_step(pp: Node) -> bool:
	match int(pp._prep):
		0:
			pp.scan.load_things(pp.city.index, pp.city.index.layers, pp._bounds)
		1:
			pp.scan.props = pp.city.get("dressing")
			pp.scan.load_lanes(pp.city.lanes, pp._bounds)
		2:
			# (P2-540) the crowd's bodies one a tick (setup_begin, then add_next until none is pending), unless early()
			# made them before the zone came near; either way they take this zone's box
			var b: Rect2 = pp._bounds
			var y0: float = pp.city.ground_at(b.get_center().x, b.get_center().y, NAN, false, true).y
			var box := AABB(Vector3(b.position.x - 30.0, y0 - 40.0, b.position.y - 30.0), Vector3(b.size.x + 60.0, 90.0, b.size.y + 60.0))
			var fresh: bool = pp.bodies == null
			if fresh:
				_make_bodies(pp)
				if not pp.bodies.setup_begin(_k(pp, "CAPACITY"), box):
					return _no_bodies(pp)
			pp.bodies.set_bounds(box)
			if pp.animals != null:
				pp.animals.set_bounds(box)
			if int(pp.bodies.pending()) > 0:
				if not fresh and not pp.bodies.add_next():
					return _no_bodies(pp)
				if int(pp.bodies.pending()) > 0 or fresh:
					return false
			if (pp.bodies.bodies as Dictionary).is_empty():
				pp.bodies.error = "no crowd body is built"
				return _no_bodies(pp)
		3:
			if pp.animals == null:
				_make_animals(pp)
			# (P2-540) one kind a tick
			if not pp.animals.setup_next(pp, pp.bodies.get_child(0).custom_aabb):
				return false
		4:
			for p: Dictionary in pp.zone.get("paths", []):
				var pts := PackedVector3Array()
				for q: Variant in p.pts_km:
					var w: Vector2 = pp.km(q)
					# the ground, never a street prop on it (a stall roof read as ground lifted a whole stretch of a path 2.5 m: P2-299)
					pts.append(Vector3(w.x, float(pp.city.ground_at(w.x, w.y, NAN, false, true).y), w.y))
				var pi: int = pp.walk.add_path(str(p.id), pts, float(p.half))
				pp.path_defs.append({"def": p, "walkers": 0})
				for i in int(pp.walk.paths[pi].ns):
					pp._queue.append([pi, i])
	pp._prep = int(pp._prep) + 1
	return int(pp._prep) > 4


## (P2-540) While every zone sleeps, a part a call of what a wake would make first: the crowd's bodies and the animals'
## nodes (their pipelines, 12 to 25 ms a tick, made on entering the tree), one body or kind a call, each only once its
## file is in memory. Done when the game starts, so no wake as a car comes into a zone pays for them. True when done.
static func early(pp: Node) -> bool:
	var box := AABB(Vector3(-1.0, -1.0, -1.0), Vector3(2.0, 2.0, 2.0))
	if pp.bodies == null:
		_make_bodies(pp)
		return not pp.bodies.setup_begin(_k(pp, "CAPACITY"), box) and _no_bodies(pp)
	if int(pp.bodies.pending()) > 0:
		if pp.bodies.next_ready() and not pp.bodies.add_next():
			return _no_bodies(pp)
		return false
	if pp.animals == null:
		_make_animals(pp)
	return pp.animals.setup_next(pp, box)


static func _make_bodies(pp: Node) -> void:
	var bodies: Node3D = CrowdBodies.new()
	bodies.name = "Bodies"
	pp.bodies = bodies
	pp.add_child(bodies)


static func _make_animals(pp: Node) -> void:
	var animals: Node3D = Animals.new()
	animals.name = "Animals"
	pp.animals = animals
	pp.add_child(animals)


## The crowd's bodies could not be made: the zone stays asleep and draws nobody.
static func _no_bodies(pp: Node) -> bool:
	pp.error = pp.bodies.error
	print("people: %s" % pp.error)
	pp.state = "asleep"
	pp.data = {}
	return false


## A tick of a waking zone: a prep part, a slice of the walk grids (each cell asks the world whether a body fits there
## and how high the ground is), or a slice of the end.
static func step(pp: Node) -> void:
	if int(pp._prep) <= 4:
		var t0 := Time.get_ticks_usec()
		if not prep_step(pp) and pp.state != "waking":
			return
		_count(pp, t0)
		return
	var space: PhysicsDirectSpaceState3D = pp.get_world_3d().direct_space_state
	# by the clock: a little a tick while the camera is still on its way (no hitch in play), a lot when it stands in
	# the zone already (a start or a jump there: the world is loading anyway and the street should not stay empty)
	var c: Vector2 = pp.km(pp.zone.centre_km)
	var focus: Vector3 = pp._focus()
	var near := Vector2(focus.x - c.x, focus.z - c.y).length() < float(pp.zone.get("near_m", 170.0))
	var t_start := Time.get_ticks_usec()
	var until := t_start + (_k(pp, "WAKE_NEAR_US") if near else _k(pp, "WAKE_FAR_US"))
	if int(pp._finish) == 0:
		var queue: Array = pp._queue
		while not queue.is_empty() and Time.get_ticks_usec() < until:
			var job: Array = queue.pop_back()
			Layout.grid_row(pp, space, int(job[0]), int(job[1]))
			Layout.grid_steps(pp, space, int(job[0]), int(job[1]))
		if queue.is_empty():
			pp._finish = 1
	else:
		finish_step(pp, t_start + _k(pp, "FINISH_US"))
	_count(pp, t_start)


## A constant of people.gd (no preload of it here: it preloads this file).
static func _k(pp: Node, name: String) -> int:
	return int((pp.get_script() as Script).get_script_constant_map()[name])


static func _count(pp: Node, t0: int) -> void:
	pp._wake_ticks = int(pp._wake_ticks) + 1
	pp._wake_worst = maxi(int(pp._wake_worst), int(Time.get_ticks_usec() - t0))


## The end of a wake, a slice a tick (until `until`, at least one step): the walk grid's edges and links, the stands
## laid out, the people put down, then the animals; awake after the last. Seen or not: the zone wakes while the camera
## is still on its way.
static func finish_step(pp: Node, until: int) -> void:
	match int(pp._finish):
		1:
			var walk: RefCounted = pp.walk
			for e: Array in pp._edges:
				var ep: Dictionary = walk.paths[int(e[0])]
				walk.set_cell(int(e[0]), int(e[1]), int(e[2]), false, (ep.ys as PackedFloat32Array)[int(e[1]) * int(ep.nl) + int(e[2])])
			pp.skipped["edges"] = (pp._edges as Array).size() / 2
			pp._edges.clear()
			walk.link(float(pp.zone.get("join_m", 1.5)))
			pp._layout = Layout.stands_begin(pp)
			pp._finish = 2
		2:
			if Layout.stands_step(pp, pp._layout, maxi(1, until - Time.get_ticks_usec())):
				pp._layout = {}
				pp._fill_si = 0
				pp._fill_pi = 0
				pp._finish = 3
		3:
			if fill(pp, until):
				pp._finish = 4
		4:
			pp.bodies.set_night(float(Spots.light_weights(DayClock.hour).night))
			pp.animals.wake(pp.zone)
			pp.animals.tick(0.0, DayClock.hour, pp._focus(), true)
			pp._finish = 0
			pp.state = "awake"
			pp.awake = true
			pp.wake = {"ms": Time.get_ticks_msec() - int(pp._wake_t0), "ticks": pp._wake_ticks, "worstTickUs": pp._wake_worst}
			print("people: zone %s awake, %d people (%d walking), %d paths, %d stands" % [pp.zone_id, (pp.people as Dictionary).size(), pp.walk.count, (pp.walk.paths as Array).size(), (pp.stands as Array).size()])


## The people of a waking zone put down: each stand to its count, then each path, one at least a call, until `until`.
## True when all are down. The same as people.gd _reconcile(true) on a zone with nobody yet, in slices.
static func fill(pp: Node, until: int) -> bool:
	var hour: float = DayClock.hour
	var focus: Vector3 = pp._focus()
	var stands: Array = pp.stands
	while int(pp._fill_si) < stands.size():
		var si := int(pp._fill_si)
		var st: Dictionary = stands[si]
		var want := mini(Spots.want(st.def, float(st.night), hour), (st.slots as Array).size())
		var slots: Array = st.slots
		var have := 0
		for sl: Dictionary in slots:
			if int(sl.person) >= 0:
				have += 1
		var k := 0
		while have < want and k < slots.size():
			k += 1
			if int((slots[k - 1] as Dictionary).person) < 0 and pp._add_stander(si, k - 1):
				have += 1
		pp._fill_si = si + 1
		if Time.get_ticks_usec() >= until:
			return false
	var night := float(pp.zone.get("night_share", 0.1))
	var defs: Array = pp.path_defs
	# (P2-792) the walkers draw from a sequence of their own: every stander and stall seller before them took a varying
	# count of the zone's numbers, so a stall row added to the dressing (P2-772 round 2: 7 sellers became 28) moved where
	# every walker of the zone spawned (pd01_chowk_to_fort 46 to 37 people in view with no change of its own counts)
	if int(pp._fill_pi) == 0:
		pp._rng.seed = hash(str(pp.zone_id) + ":walkers") + int(pp.zone.get("seed", 1))
	while int(pp._fill_pi) < defs.size():
		var pi := int(pp._fill_pi)
		var pd: Dictionary = defs[pi]
		var want := Spots.want(pd.def, night, hour)
		var tries := 0
		# (P2-960) a people ring woken again round the player puts its walkers down only out of sight
		var anywhere := not bool(pp.zone.get("unseen_fill", false))
		while int(pd.walkers) < want and tries < 12:
			tries += 1
			pp._add_walker(pi, anywhere, focus)
		pp._fill_pi = pi + 1
		if Time.get_ticks_usec() >= until:
			return int(pp._fill_pi) >= defs.size()
	return true
