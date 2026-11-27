## The people of the street (P2-162, the seed of the P3 crowds; docs/ARCHITECTURE.md "People (P2-162)"). A child of
## the streamed city ("People"). Zones of game/data/people/zones.json wake when the camera comes near and their ground
## is attached: the zone's paths get their walk grids from the world (people_scan.gd, a few hundred questions a tick),
## its stands and spots are laid out (people_spots.gd), then people are put down for the hour: standing, talking, on
## the phone, sitting where a seat is, and walking the footpaths (people_walk.gd). The hour changes how many: people
## come and go only out of sight or beyond UNSEEN_M. Bodies are drawn by characters/crowd/crowd_bodies.gd.
## One people system: P3-027 (crowd bodies and tiers) and P3-028 (pedestrians) grow from these files.
## Steps on SimClock.sim_tick. Checks and numbers for the harness: people_checks.gd (info, in_view, check).
extends Node3D

const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const Walk := preload("res://ai/people_walk.gd")
const Scan := preload("res://ai/people_scan.gd")
const Spots := preload("res://ai/people_spots.gd")
const Checks := preload("res://ai/people_checks.gd")
const Animals := preload("res://ai/street_animals.gd")
const Layout := preload("res://ai/people_layout.gd")
const DATA := "res://data/people/zones.json"
## The body pool. The PD-01 zone asks for 222 by day and 262 at dusk plus its spots (P2-444, the denser Chowk); 260
## clamped the dusk peak (alive 260 of 263 wanted, P2-461), so the pool has room for the peak and the come-and-go.
const CAPACITY := 300
## Microseconds a tick spent on the walk grids while a zone wakes: with the camera still far from the zone's middle,
## and with it already there.
const WAKE_FAR_US := 900
const WAKE_NEAR_US := 5000
## (P2-517) Microseconds a tick for the end of a wake (the stands laid out, the people put down): all at once it took
## 50 to 58 ms in one tick as a car came into PD-01 at speed.
const FINISH_US := 3000
## A walk grid cell is free when a body with this much room round it fits at its middle (m): a walker anywhere in
## the cell (a quarter metre along, 15 cm across from the middle) is then clear by the checks' own body.
const GRID_ROOM := 0.3
## People come and go only outside the view or beyond this (m).
const UNSEEN_M := 60.0
## Poses of a standing person -> the clip tags that may play it (bodies.json `clips`).
const POSE_TAGS := {"idle": ["idle"], "listen": ["idle", "listen"], "talk": ["talk"], "phone": ["phone"], "wait": ["wait"],
	"hail": ["hail"], "lean": ["lean"], "sit": ["sit"]}
## How far a sitting clip's own seat height may be off the seat it is put on (m).
const SEAT_TOL := 0.09

var city: Node3D = null
var data := {}
var error := ""
var bodies: Node3D = null
var animals: Node3D = null
var walk := Walk.new()
var scan := Scan.new()
var zone_id := ""
var zone := {}
## "asleep", "waking" or "awake".
var state := "asleep"
var awake := false
## Per stand and spot: {def, slots: [{pos: Vector3, heading, pose, group, of, person (-1 none), seat}], want}.
var stands: Array[Dictionary] = []
## Per path index: {def, walkers: n}.
var path_defs: Array[Dictionary] = []
## Person (draw id) -> {kind: "stand" | "walk", walker, stand, slot, pos, pose, key, sex, age, look, height, build,
## body, clip, lift, tags, idle (a blocked walker stands)}.
var people := {}
var skipped := {"slots": 0, "seats": 0, "why": {}}
var tick_us := PackedInt32Array()
## Microseconds spent in people_walk.gd step() since the zone woke (a share of tick_us; info prints the average).
var walk_us := 0
var ticks := 0

var _walker_person := {}
## Look key -> how many people alive wear it (the clone rule asks this first).
var _keys := {}
# per walker index (people_walk.gd): what the tick needs without a dictionary read
var _w_id := PackedInt32Array()
var _w_scale := PackedVector3Array()
var _w_lift := PackedFloat32Array()
var _offset := Vector2.ZERO
var _rng := RandomNumberGenerator.new()
var _queue: Array = []
var _edges: Array = []
## How the last wake went: {ms (from the first grid question to the first person), ticks, worstTickUs}.
var wake := {}
var _wake_t0 := 0
var _wake_ticks := 0
var _wake_worst := 0
var _hints := {}
var _bounds := Rect2()
var _corridor := PackedVector2Array()
var _poll := 0
## (P2-517) The end of a wake in slices once the walk grids are done: 0 grids, 1 links, 2 stands (_layout), 3 people
## (_fill_si, _fill_pi: the next stand and path to fill), 4 the animals, then awake.
var _finish := 0
## (P2-517) The start of a wake in parts (_prep_step): 0 to 4, then the walk grids.
var _prep := 0
var _layout := {}
var _fill_si := 0
var _fill_pi := 0


## People are there when the game is played; a harness run (--verify) and the grey world get them only when asked
## (--people=on), so the scenarios and approved shots of other work keep their frames and their cost (the same rule
## as --traffic of the traffic zones). --people=off never.
static func wanted(args: PackedStringArray) -> bool:
	return "--people=on" in args or (not "--people=off" in args and not "--verify" in args and not "--grey" in args)


func setup(world: Node3D) -> void:
	city = world
	if not wanted(OS.get_cmdline_user_args()):
		state = "off"
		return
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
	if not (d is Dictionary):
		error = "%s is missing or does not parse" % DATA
		return
	var bad := Spots.validate(d)
	bad.append_array(Looks.validate(Looks.data()))
	if not bad.is_empty():
		error = "; ".join(bad)
		print("people: %s" % error)
		return
	data = d
	CrowdBodies.prefetch()
	var off: Array = city.index.raw.get("offset", [0.0, 0.0])
	_offset = Vector2(float(off[0]), float(off[1]))


func _ready() -> void:
	SimClock.sim_tick.connect(_tick)


func _exit_tree() -> void:
	if SimClock.sim_tick.is_connected(_tick):
		SimClock.sim_tick.disconnect(_tick)
	if bodies == null and not data.is_empty():
		CrowdBodies.drop_prefetch()


## Game km (final_network.json: x east, y north) to world metres (x, z).
func km(p: Variant) -> Vector2:
	return Vector2(float(p[0]) * 1000.0 + _offset.x, -(float(p[1]) * 1000.0) + _offset.y)


func _focus() -> Vector3:
	var cam := get_viewport().get_camera_3d()
	if cam != null:
		return cam.global_position
	var p := get_tree().get_first_node_in_group("player") as Node3D
	return p.global_position if p != null else Vector3.ZERO


func _tick(dt: float) -> void:
	if data.is_empty() or city == null or not city.booted:
		return
	var t0 := Time.get_ticks_usec()
	ticks += 1
	var focus := _focus()
	match state:
		"asleep":
			_poll += 1
			if _poll % 10 == 0:
				_try_wake(focus)
		"waking":
			_wake_step()
		"awake":
			var c := km(zone.centre_km)
			if Vector2(focus.x - c.x, focus.z - c.y).length() > float(zone.get("sleep_m", 520.0)):
				_sleep()
			else:
				_step(dt, focus)
	if bodies != null:
		bodies.tick(dt, focus, get_viewport().get_camera_3d())
	if tick_us.size() >= 240:
		tick_us.remove_at(0)
	tick_us.append(Time.get_ticks_usec() - t0)


# ------------------------------------------------------------------ waking and sleeping


func _try_wake(focus: Vector3) -> void:
	for zid: String in data.zones:
		var z: Dictionary = data.zones[zid]
		var c := km(z.centre_km)
		if Vector2(focus.x - c.x, focus.z - c.y).length() > float(z.get("activate_m", 300.0)):
			continue
		# the world must be there: nothing of the ring still loading (colliders attach a few chunks a frame: a wall
		# that arrives after the walk grid was asked would stand in a walker's way unseen), ground under every path
		var q: Dictionary = city.core.info().get("queue", {})
		if int(q.get("attach", 0)) + int(q.get("reading", 0)) + int(q.get("waiting", 0)) > 0:
			return
		for p: Dictionary in z.get("paths", []):
			for v: Variant in p.pts_km:
				var a := km(v)
				if not city.ground_at(a.x, a.y, NAN, false, true).hit:
					return
		_wake(zid, z)
		return


func _wake(zid: String, z: Dictionary) -> void:
	zone_id = zid
	zone = z
	state = "waking"
	awake = false
	_rng.seed = hash(zid) + int(z.get("seed", 1))
	var lo := km(z.bounds_km[0])
	var hi := km(z.bounds_km[1])
	_bounds = Rect2(lo.min(hi), (hi - lo).abs())
	_corridor = PackedVector2Array()
	for p: Variant in z.get("corridor_km", []):
		_corridor.append(km(p))
	walk = Walk.new()
	walk_us = 0
	_prep = 0
	_finish = 0
	_wake_t0 = Time.get_ticks_msec()
	_wake_ticks = 0
	_wake_worst = 0
	path_defs.clear()
	_queue.clear()


## (P2-517) The start of a wake, one part a tick (all of it in the first tick took about 40 ms as a car came into PD-01
## at speed): the zone's things, its lanes, the crowd's bodies and the animals (once), then its paths. True when done.
func _prep_step() -> bool:
	match _prep:
		0:
			scan.load_things(city.index, city.index.folder, _bounds)
		1:
			scan.props = city.get("dressing")
			scan.load_lanes(city.lanes, _bounds)
		2:
			if bodies == null:
				bodies = CrowdBodies.new()
				bodies.name = "Bodies"
				add_child(bodies)
				var y0: float = city.ground_at(_bounds.get_center().x, _bounds.get_center().y, NAN, false, true).y
				if not bodies.setup(CAPACITY, AABB(Vector3(_bounds.position.x - 30.0, y0 - 40.0, _bounds.position.y - 30.0), Vector3(_bounds.size.x + 60.0, 90.0, _bounds.size.y + 60.0))):
					error = bodies.error
					print("people: %s" % error)
					state = "asleep"
					data = {}
					return false
		3:
			if animals == null:
				animals = Animals.new()
				animals.name = "Animals"
				add_child(animals)
				animals.setup(self, bodies.get_child(0).custom_aabb)
		4:
			for p: Dictionary in zone.get("paths", []):
				var pts := PackedVector3Array()
				for q: Variant in p.pts_km:
					var w := km(q)
					# the ground, never a street prop on it (a stall roof read as ground lifted a whole stretch of a path 2.5 m: P2-299)
					pts.append(Vector3(w.x, float(city.ground_at(w.x, w.y, NAN, false, true).y), w.y))
				var pi := walk.add_path(str(p.id), pts, float(p.half))
				path_defs.append({"def": p, "walkers": 0})
				for i in int(walk.paths[pi].ns):
					_queue.append([pi, i])
	_prep += 1
	return _prep > 4


## A slice of the walk grids: each cell asks the world whether a body fits there and how high the ground is.
func _wake_step() -> void:
	if _prep <= 4:
		var t0 := Time.get_ticks_usec()
		if not _prep_step() and state != "waking":
			return
		_wake_ticks += 1
		_wake_worst = maxi(_wake_worst, int(Time.get_ticks_usec() - t0))
		return
	var space := get_world_3d().direct_space_state
	# by the clock: a little a tick while the camera is still on its way (no hitch in play), a lot when it stands in
	# the zone already (a start or a jump there: the world is loading anyway and the street should not stay empty)
	var c := km(zone.centre_km)
	var focus := _focus()
	var near := Vector2(focus.x - c.x, focus.z - c.y).length() < float(zone.get("near_m", 170.0))
	var t_start := Time.get_ticks_usec()
	var until := t_start + (WAKE_NEAR_US if near else WAKE_FAR_US)
	if _finish == 0:
		while not _queue.is_empty() and Time.get_ticks_usec() < until:
			var job: Array = _queue.pop_back()
			var pi := int(job[0])
			var i := int(job[1])
			Layout.grid_row(self, space, pi, i)
		if _queue.is_empty():
			_finish = 1
	else:
		_finish_step(t_start + FINISH_US)
	_wake_ticks += 1
	_wake_worst = maxi(_wake_worst, int(Time.get_ticks_usec() - t_start))


## (P2-517) The end of a wake, a slice a tick (until `until`, at least one step): the walk grid's edges and links, the
## stands laid out, the people put down stand by stand and path by path (the same draws in the same order as at
## once), then the animals; awake after the last. Seen or not: the zone wakes while the camera is still on its way.
func _finish_step(until: int) -> void:
	match _finish:
		1:
			for e: Array in _edges:
				var ep: Dictionary = walk.paths[int(e[0])]
				walk.set_cell(int(e[0]), int(e[1]), int(e[2]), false, (ep.ys as PackedFloat32Array)[int(e[1]) * int(ep.nl) + int(e[2])])
			skipped["edges"] = _edges.size() / 2
			_edges.clear()
			walk.link(float(zone.get("join_m", 1.5)))
			_layout = Layout.stands_begin(self)
			_finish = 2
		2:
			if Layout.stands_step(self, _layout, maxi(1, until - Time.get_ticks_usec())):
				_layout = {}
				_fill_si = 0
				_fill_pi = 0
				_finish = 3
		3:
			if _fill(until):
				_finish = 4
		4:
			bodies.set_night(float(Spots.light_weights(DayClock.hour).night))
			animals.wake(zone)
			animals.tick(0.0, DayClock.hour, _focus(), true)
			_finish = 0
			state = "awake"
			awake = true
			wake = {"ms": Time.get_ticks_msec() - _wake_t0, "ticks": _wake_ticks, "worstTickUs": _wake_worst}
			print("people: zone %s awake, %d people (%d walking), %d paths, %d stands" % [zone_id, people.size(), walk.count, walk.paths.size(), stands.size()])


## (P2-517) The people of a waking zone put down: each stand to its count, then each path, one at least a call, until
## `until`. True when all are down. The same as _reconcile(true) on a zone with nobody yet, in slices.
func _fill(until: int) -> bool:
	var hour: float = DayClock.hour
	var focus := _focus()
	while _fill_si < stands.size():
		var st: Dictionary = stands[_fill_si]
		var want := mini(Spots.want(st.def, float(st.night), hour), (st.slots as Array).size())
		var slots: Array = st.slots
		var have := 0
		for sl: Dictionary in slots:
			if int(sl.person) >= 0:
				have += 1
		var k := 0
		while have < want and k < slots.size():
			k += 1
			if int((slots[k - 1] as Dictionary).person) < 0 and _add_stander(_fill_si, k - 1):
				have += 1
		_fill_si += 1
		if Time.get_ticks_usec() >= until:
			return false
	var night := float(zone.get("night_share", 0.1))
	while _fill_pi < path_defs.size():
		var pd: Dictionary = path_defs[_fill_pi]
		var want := Spots.want(pd.def, night, hour)
		var tries := 0
		while int(pd.walkers) < want and tries < 12:
			tries += 1
			_add_walker(_fill_pi, true, focus)
		_fill_pi += 1
		if Time.get_ticks_usec() >= until:
			return _fill_pi >= path_defs.size()
	return true


static func _flat(p: Vector3) -> Vector2:
	return Vector2(p.x, p.z)


func _sleep() -> void:
	for id: int in people.keys():
		_remove(id)
	stands.clear()
	path_defs.clear()
	animals.sleep()
	walk = Walk.new()
	state = "asleep"
	awake = false
	zone_id = ""
	zone = {}


# ------------------------------------------------------------------ who is there


func _visible(pos: Vector3, focus: Vector3) -> bool:
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return false
	return pos.distance_to(focus) < UNSEEN_M and cam.is_position_in_frustum(pos + Vector3(0, 1.0, 0))


## Brings every stand and path to the count its hour wants. `all`: at once, seen or not (the zone just woke); else at
## most a few changes, only out of sight.
func _reconcile(all: bool) -> void:
	var hour: float = DayClock.hour
	var focus := _focus()
	var budget := 9999 if all else 3
	for si in stands.size():
		var st: Dictionary = stands[si]
		var want := mini(Spots.want(st.def, float(st.night), hour), (st.slots as Array).size())
		var have := 0
		for sl: Dictionary in st.slots:
			if int(sl.person) >= 0:
				have += 1
		var slots: Array = st.slots
		var k := 0
		while have < want and k < slots.size() and budget > 0:
			var sl: Dictionary = slots[k]
			k += 1
			if int(sl.person) >= 0 or (not all and _visible(sl.pos, focus)):
				continue
			if _add_stander(si, k - 1):
				have += 1
				budget -= 1
		k = slots.size() - 1
		while have > want and k >= 0 and budget > 0:
			var sl: Dictionary = slots[k]
			k -= 1
			if int(sl.person) < 0 or (not all and _visible(sl.pos, focus)):
				continue
			_remove(int(sl.person))
			have -= 1
			budget -= 1
	var night := float(zone.get("night_share", 0.1))
	for pi in path_defs.size():
		var pd: Dictionary = path_defs[pi]
		var want := Spots.want(pd.def, night, hour)
		var tries := 0
		while int(pd.walkers) < want and budget > 0 and tries < (12 if all else 3):
			tries += 1
			if _add_walker(pi, all, focus):
				budget -= 1
		if int(pd.walkers) > want and budget > 0:
			for id: int in people:
				var p: Dictionary = people[id]
				if str(p.kind) == "walk" and int(p.home) == pi and not _visible(p.pos, focus):
					_remove(id)
					budget -= 1
					break


## A new person's look and body for a place: nobody within 8 m wears the same look in the same colours (the clone
## rule, GOLDEN_STREET.md row 11). {body, look fields...} or {} when the crowd is full.
func _draw_person(pos: Vector3, def: Dictionary) -> Dictionary:
	var looks := Looks.data()
	var tags: Array = def.get("tags", [])
	var sex_want := str(def.get("sex", ""))
	var female_share := float(def.get("female_share", zone.get("female_share", 0.38)))
	var best := {}
	for attempt in 14:
		var sex := sex_want if sex_want in ["m", "f"] else ("f" if _rng.randf() < female_share else "m")
		var list := Looks.choices(looks, sex, tags)
		if list.is_empty():
			list = Looks.choices(looks, sex, [])
		var rnd := PackedFloat32Array()
		for k in 16:
			rnd.append(_rng.randf())
		var p := Looks.draw(looks, Looks.weighted(list, _rng.randf()), rnd)
		best = p
		# nobody alive wears this look in these colours: taken; after a few draws, nobody within 8 m is enough
		if int(_keys.get(str(p.key), 0)) == 0:
			break
		if attempt < 8:
			continue
		var alike := false
		for id: int in people:
			var o: Dictionary = people[id]
			if str(o.key) == str(p.key) and (o.pos as Vector3).distance_to(pos) < 8.0:
				alike = true
				break
		if not alike:
			break
	var body_list: Array[String] = bodies.bodies_of(str(best.sex))
	if body_list.is_empty():
		return {}
	best["body"] = body_list[_rng.randi() % body_list.size()]
	return best


func _clip_for(body: String, kind: String, tags: Array) -> String:
	var list: Array[String] = bodies.clips_of(body, kind, tags)
	if list.is_empty():
		list = bodies.clips_of(body, kind)
	return list[_rng.randi() % list.size()] if not list.is_empty() else ""


func _add_stander(si: int, k: int) -> bool:
	var st: Dictionary = stands[si]
	var sl: Dictionary = st.slots[k]
	var pose := str(sl.pose)
	var p := _draw_person(sl.pos, st.def)
	if p.is_empty():
		return false
	var kind := "sit" if pose == "sit" else "stand"
	var clip := _clip_for(str(p.body), kind, POSE_TAGS.get(pose, ["idle"]))
	if clip == "":
		return false
	var lift := 0.0
	var height := float(p.height)
	if pose == "sit":
		# the clip's seat on the measured seat: the body's size is drawn again until the two agree
		var c: Dictionary = bodies.clip(str(p.body), clip)
		var rest := float(bodies.bodies[str(p.body)].rest_height)
		height = clampf(float(sl.seat) / maxf(float(c.seat), 0.2) * rest, 1.5, 1.82)
		if absf(float(c.seat) * height / rest - float(sl.seat)) > SEAT_TOL:
			return false
	var id: int = bodies.add(str(p.body), p.texels)
	if id < 0:
		return false
	bodies.place(id, sl.pos, float(sl.heading), height, float(p.build), clip, lift)
	bodies.play(id, clip, _rng.randf_range(0.92, 1.06))
	sl.person = id
	walk.mark(sl.pos.x, sl.pos.z, 0.45, true)
	sl["static"] = walk.add_static(sl.pos.x, sl.pos.z)
	_keys[str(p.key)] = int(_keys.get(str(p.key), 0)) + 1
	people[id] = {"kind": "stand", "stand": si, "slot": k, "pos": sl.pos, "pose": pose, "key": p.key, "sex": p.sex, "age": p.age,
		"look": p.look, "height": height, "build": p.build, "body": p.body, "clip": clip, "of": sl.of, "since": ticks}
	return true


func _add_walker(pi: int, anywhere: bool, focus: Vector3) -> bool:
	var path: Dictionary = walk.paths[pi]
	var def: Dictionary = path_defs[pi].def
	var s := _rng.randf() * float(path.len)
	var dir := 1.0 if _rng.randf() < 0.5 else -1.0
	if not anywhere:
		# from a portal when the path has one out of sight, else anywhere out of sight
		var ends := []
		for e in 2:
			if bool(path.open[e]) and not _visible(walk.end_point(pi, e), focus):
				ends.append(e)
		if not ends.is_empty():
			var e: int = ends[_rng.randi() % ends.size()]
			s = 0.3 if e == 0 else float(path.len) - 0.3
			dir = 1.0 if e == 0 else -1.0
		elif _visible(walk.point(pi, s, 0.0), focus):
			return false
	# the place first (a full strip costs nothing more), then the person
	var w := walk.spawn(pi, s, dir, 1.3, _rng.randf_range(0.15, 0.9))
	if w < 0:
		return false
	var p := _draw_person(walk.w_pos[w], def)
	if p.is_empty():
		walk.remove(w)
		return false
	var tags: Array = ["slow"] if str(p.age) == "elder" else (["phone"] if _rng.randf() < 0.07 else (["f", "any"] if str(p.sex) == "f" else ["any"]))
	var clip := _clip_for(str(p.body), "walk", tags)
	var c: Dictionary = bodies.clip(str(p.body), clip)
	var scale := float(p.height) / float(bodies.bodies[str(p.body)].rest_height)
	var own := float(c.speed) * scale
	var speed := clampf(own * _rng.randf_range(0.9, 1.06), 0.75, 1.7)
	walk.w_speed[w] = speed
	walk.w_v[w] = speed
	walk.w_want[w] = speed
	var id: int = bodies.add(str(p.body), p.texels)
	if id < 0:
		walk.remove(w)
		return false
	var idle := _clip_for(str(p.body), "stand", ["idle"])
	bodies.place(id, walk.w_pos[w], walk.w_head[w], float(p.height), float(p.build), clip)
	bodies.play(id, clip, speed / own)
	_walker_person[w] = id
	while _w_id.size() <= w:
		_w_id.append(-1)
		_w_scale.append(Vector3.ONE)
		_w_lift.append(0.0)
	_w_id[w] = id
	_w_scale[w] = Vector3(scale * float(p.build), scale, scale * float(p.build))
	_w_lift[w] = float(c.ground) * scale
	path_defs[pi].walkers = int(path_defs[pi].walkers) + 1
	_keys[str(p.key)] = int(_keys.get(str(p.key), 0)) + 1
	people[id] = {"kind": "walk", "walker": w, "home": pi, "pos": walk.w_pos[w], "pose": "walk", "key": p.key, "sex": p.sex, "age": p.age,
		"look": p.look, "height": p.height, "build": p.build, "body": p.body, "clip": clip, "walk_clip": clip, "idle_clip": idle,
		"own": own, "rate": speed / own, "lift": float(c.ground) * scale, "still": 0.0, "since": ticks}
	return true


func _remove(id: int) -> void:
	var p: Dictionary = people.get(id, {})
	if p.is_empty():
		return
	if str(p.kind) == "walk":
		walk.remove(int(p.walker))
		_walker_person.erase(int(p.walker))
		_w_id[int(p.walker)] = -1
		path_defs[int(p.home)].walkers = int(path_defs[int(p.home)].walkers) - 1
	else:
		var sl: Dictionary = stands[int(p.stand)].slots[int(p.slot)]
		sl.person = -1
		walk.mark(sl.pos.x, sl.pos.z, 0.45, false)
		walk.remove_static(int(sl.get("static", -1)))
	_keys[str(p.key)] = int(_keys.get(str(p.key), 1)) - 1
	bodies.remove(id)
	people.erase(id)


# ------------------------------------------------------------------ each tick


func _step(dt: float, focus: Vector3) -> void:
	if ticks % 20 == 0:
		walk.rates(focus)
	if ticks % 45 == 0:
		_reconcile(false)
		bodies.set_night(float(Spots.light_weights(DayClock.hour).night))
	animals.tick(dt, DayClock.hour, focus)
	var t_walk := Time.get_ticks_usec()
	walk.step(dt)
	walk_us += int(Time.get_ticks_usec() - t_walk)
	# a walker at a portal leaves (and the next reconcile brings a new person in); one in view turns back instead
	for w in walk.arrived:
		var id := int(_walker_person.get(w, -1))
		if id < 0:
			continue
		if _visible(walk.w_pos[w], focus) and not bool(path_defs[int(people[id].home)].def.get("door", false)):
			walk.w_dir[w] = -walk.w_dir[w]
		else:
			_remove(id)
	var wt := walk.ticks
	for w in _w_id.size():
		var id := _w_id[w]
		if id < 0:
			continue
		var rate := int(walk.w_rate[w])
		if (wt + w) % rate != 0:
			continue
		var pos := walk.w_pos[w]
		pos.y -= _w_lift[w]
		bodies.move(id, pos, Basis(Vector3.UP, PI - walk.w_head[w]).scaled_local(_w_scale[w]))
		# the clip follows the pace a few times a second: a walker that has to wait stands, then walks again
		if (wt / rate + w) % Walk.THINK != 0:
			continue
		var p: Dictionary = people[id]
		p.pos = walk.w_pos[w]
		var v := walk.w_v[w]
		if v < 0.12:
			p.still = float(p.still) + dt * float(rate * Walk.THINK)
			if float(p.still) > 0.5 and str(p.clip) != str(p.idle_clip) and str(p.idle_clip) != "":
				p.clip = p.idle_clip
				bodies.play(id, str(p.idle_clip), 1.0)
		else:
			p.still = 0.0
			var r := v / float(p.own)
			if str(p.clip) != str(p.walk_clip):
				p.clip = p.walk_clip
				p.rate = r
				bodies.play(id, str(p.walk_clip), r)
			elif absf(r - float(p.rate)) > 0.06:
				p.rate = r
				bodies.set_rate(id, r)


## Every walker's place written back to its row (the checks and the hooks read `pos`; the tick keeps it only roughly).
func sync_positions() -> void:
	for w: int in _walker_person:
		people[_walker_person[w]].pos = walk.w_pos[w]


# ------------------------------------------------------------------ numbers (people_checks.gd)


func info(list := false) -> Dictionary:
	sync_positions()
	return Checks.info(self, list)


func in_view(reach := 80.0, list := false) -> Dictionary:
	sync_positions()
	return Checks.in_view(self, reach, list)


func check() -> Dictionary:
	sync_positions()
	return Checks.check(self)


## The ground height near (x, z) for a standing spot (people_layout.gd).
func _ground_hint(x: float, z: float) -> float:
	return Layout.ground_hint(self, x, z)
